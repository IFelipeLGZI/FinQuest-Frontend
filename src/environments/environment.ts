// Usado no build de produção (o site publicado na Vercel)
export const environment = {
  production: true,
  // Endereço da API no Render. Trocar pelo endereço real depois de criar o serviço lá.
  apiUrl: 'https://finquest-api-wnk0.onrender.com',
  // Client ID do Google (Google Cloud Console > Credenciais). Não é segredo: pode ficar no código.
  googleClientId: '716730329351-vlihthj7nltol7cv5buejusrhecdaojb.apps.googleusercontent.com'
};
