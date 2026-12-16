# Bettergram

Extensão de Chrome que muda o Instagram no navegador para você ver só o que importa e passar menos tempo lá.

- Feed em ordem cronológica, só de quem você segue
- Sem posts patrocinados
- Sem a aba de Reels
- Stories de quem você segue na lateral, no lugar das sugestões
- Relógio com o tempo que você passou no Instagram hoje (zera à meia-noite)
- Ocultar conversas escolhidas da caixa de entrada

Cada função pode ser ligada ou desligada clicando no ícone da extensão.

## Como instalar

1. Baixe o [`bettergram.zip`](docs/bettergram.zip) e descompacte.
2. Guarde a pasta em um lugar onde ela possa ficar. O Chrome usa a extensão direto dela.
3. Abra `chrome://extensions` no Chrome.
4. Ative o **Modo do desenvolvedor**, no canto superior direito.
5. Clique em **Carregar sem compactação** e escolha a pasta descompactada.
6. Abra ou atualize o instagram.com.

Para atualizar, baixe o zip de novo, substitua o conteúdo da pasta e clique no ícone de recarregar no cartão da extensão.

## Privacidade

Nada sai do seu computador. A extensão só altera o que aparece na tela e guarda as preferências no próprio Chrome. Para montar a lista de stories, ela pede ao próprio Instagram, com a sessão já aberta, a lista de stories de quem você segue.

## Estrutura

- `instagram-extension/` — código da extensão
- `docs/` — página de instruções (GitHub Pages) e o zip para download

## Limitações

Funciona com o Instagram em inglês ou português, no Chrome do computador. Como o Instagram muda com frequência, alguma função pode parar de vez em quando.

Projeto pessoal, sem afiliação com o Instagram ou a Meta.
