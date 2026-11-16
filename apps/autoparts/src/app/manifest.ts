import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: 'Ghiyaro — غيارو', short_name: 'Ghiyaro',
    description: 'قطع الغيار · Auto parts · Автозапчасти',
    start_url: '/', scope: '/', display: 'standalone',
    background_color: '#f5f6f7', theme_color: '#143d32',
    icons: [
      {src:'/app-icons/ghiyaro-icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
      {src:'/app-icons/ghiyaro-icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
      {src:'/app-icons/ghiyaro-maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'},
    ],
    categories: ['shopping', 'business'],
  };
}
