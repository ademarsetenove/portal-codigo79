// Ponte do eSocial (roda no Vercel, Node).
// Por que aqui e não no Supabase: o servidor do eSocial pede o certificado do cliente por renegociação TLS,
// e o Deno do Supabase (rustls) não faz renegociação. O Node (OpenSSL) faz.
// Esta função só assina e envia. Quem decide o que consultar e guarda os dados é a função "esocial" do Supabase,
// que chama esta ponte com o segredo ESOCIAL_PONTE_SEGREDO.
// Segredos no Vercel (o Ademar cadastra, nunca passam pelo chat):
//   ESOCIAL_PFX_B64    certificado A1 (.pfx) em base64
//   ESOCIAL_PFX_SENHA  senha do certificado
//   ESOCIAL_PONTE_SEGREDO  mesmo valor guardado no Supabase (privado.cfg, k='esocial_ponte')
const https = require("https");
const crypto = require("crypto");
const forge = require("node-forge");

const DS = "http://www.w3.org/2000/09/xmldsig#";
const C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
const URLS = {
  consulta: "https://webservices.download.esocial.gov.br/servicos/empregador/dwlcirurgico/WsConsultarIdentificadoresEventos.svc",
  download: "https://webservices.download.esocial.gov.br/servicos/empregador/dwlcirurgico/WsSolicitarDownloadEventos.svc",
};
const NS_CONS = "http://www.esocial.gov.br/servicos/empregador/consulta/identificadores-eventos/v1_0_0";
const NS_DOWN = "http://www.esocial.gov.br/servicos/empregador/download/solicitacao/v1_0_0";

let CERT = null;
function carregaCert() {
  if (CERT) return CERT;
  const b64 = (process.env.ESOCIAL_PFX_B64 || "").replace(/\s+/g, "");
  if (!b64) throw new Error("certificado não cadastrado (ESOCIAL_PFX_B64)");
  const der = forge.util.decode64(b64);
  const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(der), false, process.env.ESOCIAL_PFX_SENHA || "");
  const keyBag = (p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || [])[0]
    || (p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || [])[0];
  if (!keyBag) throw new Error("não achei a chave dentro do certificado");
  const certs = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || []).map((b) => b.cert).filter(Boolean);
  const key = keyBag.key;
  // o certificado do titular é o que tem a mesma chave pública da chave privada
  const meu = certs.find((c) => c.publicKey && c.publicKey.n && key.n && c.publicKey.n.equals(key.n)) || certs[0];
  if (!meu) throw new Error("não achei o certificado dentro do arquivo");
  const keyPem = forge.pki.privateKeyInfoToPem(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(key)));
  const certPem = forge.pki.certificateToPem(meu);
  const cadeia = certs.filter((c) => c !== meu).map((c) => forge.pki.certificateToPem(c)).join("");
  const certB64 = forge.util.encode64(forge.asn1.toDer(forge.pki.certificateToAsn1(meu)).getBytes());
  const cn = (meu.subject.getField("CN") || {}).value || "";
  CERT = { keyPem, certPem: certPem + cadeia, certB64, cn, validade: meu.validity.notAfter.toISOString() };
  return CERT;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const b64sha256 = (s) => crypto.createHash("sha256").update(s, "utf8").digest("base64");

// Assinatura envelopada do elemento raiz <eSocial> (Reference URI=""), RSA-SHA256, C14N inclusivo.
// O XML de entrada já está em forma canônica (sem espaços, sem tags vazias abreviadas, um só xmlns),
// então o digest é calculado direto sobre o texto.
function assina(xml) {
  const C = carregaCert();
  const digest = b64sha256(xml);
  const si = `<SignedInfo><CanonicalizationMethod Algorithm="${C14N}"></CanonicalizationMethod>`
    + `<SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"></SignatureMethod>`
    + `<Reference URI=""><Transforms><Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"></Transform>`
    + `<Transform Algorithm="${C14N}"></Transform></Transforms>`
    + `<DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"></DigestMethod><DigestValue>${digest}</DigestValue></Reference></SignedInfo>`;
  // na forma canônica o SignedInfo leva o xmlns herdado de <Signature>
  const siC = si.replace("<SignedInfo>", `<SignedInfo xmlns="${DS}">`);
  const sig = crypto.createSign("RSA-SHA256").update(siC, "utf8").sign(C.keyPem, "base64");
  const assinatura = `<Signature xmlns="${DS}">${si}<SignatureValue>${sig}</SignatureValue>`
    + `<KeyInfo><X509Data><X509Certificate>${C.certB64}</X509Certificate></X509Data></KeyInfo></Signature>`;
  return xml.replace(/<\/eSocial>$/, assinatura + "</eSocial>");
}

function ideEmp(raiz) {
  return `<ideEmpregador><tpInsc>1</tpInsc><nrInsc>${raiz}</nrInsc></ideEmpregador>`;
}

function monta(b) {
  const raiz = String(b.cnpj || "").replace(/\D/g, "").slice(0, 8);
  if (raiz.length !== 8) throw new Error("CNPJ inválido");
  if (b.acao === "consulta") {
    const cpf = String(b.cpf || "").replace(/\D/g, "");
    if (cpf.length !== 11) throw new Error("CPF inválido");
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(b.dtIni) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(b.dtFim)) throw new Error("datas inválidas");
    const x = `<eSocial xmlns="http://www.esocial.gov.br/schema/consulta/identificadores-eventos/trabalhador/v1_0_0">`
      + `<consultaIdentificadoresEvts>${ideEmp(raiz)}<consultaEvtsTrabalhador><cpfTrab>${cpf}</cpfTrab>`
      + `<dtIni>${b.dtIni}</dtIni><dtFim>${b.dtFim}</dtFim></consultaEvtsTrabalhador></consultaIdentificadoresEvts></eSocial>`;
    return {
      url: URLS.consulta, ns: NS_CONS,
      action: `${NS_CONS}/ServicoConsultarIdentificadoresEventos/ConsultarIdentificadoresEventosTrabalhador`,
      corpo: `<v1:ConsultarIdentificadoresEventosTrabalhador><v1:consultaEventosTrabalhador>${assina(x)}</v1:consultaEventosTrabalhador></v1:ConsultarIdentificadoresEventosTrabalhador>`,
    };
  }
  if (b.acao === "download") {
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter((i) => /^ID[0-9A-Za-z]+$/.test(i)).slice(0, 50);
    if (!ids.length) throw new Error("sem ids");
    const x = `<eSocial xmlns="http://www.esocial.gov.br/schema/download/solicitacao/id/v1_0_0">`
      + `<download>${ideEmp(raiz)}<solicDownloadEvtsPorId>${ids.map((i) => `<id>${esc(i)}</id>`).join("")}</solicDownloadEvtsPorId></download></eSocial>`;
    return {
      url: URLS.download, ns: NS_DOWN,
      action: `${NS_DOWN}/ServicoSolicitarDownloadEventos/SolicitarDownloadEventosPorId`,
      corpo: `<v1:SolicitarDownloadEventosPorId><v1:solicitacao>${assina(x)}</v1:solicitacao></v1:SolicitarDownloadEventosPorId>`,
    };
  }
  throw new Error("ação desconhecida");
}

function envia(m) {
  const C = carregaCert();
  const env = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:v1="${m.ns}"><soapenv:Header/><soapenv:Body>${m.corpo}</soapenv:Body></soapenv:Envelope>`;
  return new Promise((res, rej) => {
    const rq = https.request(m.url, {
      method: "POST", key: C.keyPem, cert: C.certPem, timeout: 50000,
      headers: { "Content-Type": "text/xml;charset=UTF-8", SOAPAction: `"${m.action}"`, "Content-Length": Buffer.byteLength(env) },
    }, (r) => { const ch = []; r.on("data", (c) => ch.push(c)); r.on("end", () => res({ status: r.statusCode, xml: Buffer.concat(ch).toString("utf8") })); });
    rq.on("timeout", () => rq.destroy(new Error("o eSocial demorou para responder")));
    rq.on("error", rej);
    rq.end(env);
  });
}

module.exports = async (req, res) => {
  const out = (s, b) => { res.statusCode = s; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(b)); };
  try {
    const seg = process.env.ESOCIAL_PONTE_SEGREDO || "";
    const dado = String(req.headers["x-c79-ponte"] || "");
    if (!seg || dado.length !== seg.length || !crypto.timingSafeEqual(Buffer.from(dado), Buffer.from(seg))) return out(401, { erro: "sem permissão" });
    if (req.method !== "POST") return out(405, { erro: "use POST" });
    let b = req.body;
    if (typeof b === "string") b = JSON.parse(b || "{}");
    b = b || {};
    if (b.acao === "teste") { const C = carregaCert(); return out(200, { ok: true, titular: C.cn, validade: C.validade }); }
    const r = await envia(monta(b));
    return out(200, { ok: true, status: r.status, xml: r.xml });
  } catch (e) {
    return out(200, { ok: false, erro: String((e && e.message) || e).slice(0, 300) });
  }
};
module.exports._assina = assina;
module.exports._monta = monta;
