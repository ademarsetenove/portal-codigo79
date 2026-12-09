# Antes de cada publicação: grava o mesmo número de versão no index.html e no version.json.
# O portal compara os dois e mostra "Tem uma versão nova do portal" para quem está com a página aberta.
import re, time, pathlib
b = time.strftime('%Y%m%d%H%M%S')
p = pathlib.Path(__file__).resolve().parent.parent
f = p / 'index.html'
s = f.read_text()
s = re.sub(r"const C79_BUILD='[0-9]+';", f"const C79_BUILD='{b}';", s)
f.write_text(s)
(p / 'version.json').write_text('{"b":"%s"}\n' % b)
print(b)
