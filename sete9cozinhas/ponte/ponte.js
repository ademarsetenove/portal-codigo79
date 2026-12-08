// Recebe da página e repassa para o fundo da extensão. Também avisa se o KDS deles está aberto.
window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data || !e.data.__ponte79) return;
  try { chrome.runtime.sendMessage({ tipo: 'kds', texto: e.data.texto }); } catch (err) {}
});
setInterval(() => { try { chrome.runtime.sendMessage({ tipo: 'vivo', kds: location.pathname.startsWith('/kds') }); } catch (err) {} }, 20000);
