import { CONFIG } from '@/config-global';
import { getAsiaHomeData } from '@/actions/asia';
import { AsiaHomeView } from '@/sections/asia/asia-home-view';

// ----------------------------------------------------------------------

export const dynamic = 'force-dynamic';

export const metadata = {
  title: `Watch Asian Dramas & Movies Online Free (K-Drama, C-Drama, J-Drama, Thai) — ${CONFIG.site.name}`,
  description: `Stream trending K-Dramas, Chinese dramas, Japanese dramas, Thai lakorns, and Asian movies in HD free on ${CONFIG.site.name}.`,
  keywords: [
    'watch asian dramas online free',
    'k-drama stream hd',
    'c-drama online free',
    'j-drama',
    'thai drama',
    'youplex asia',
  ],
  openGraph: {
    title: `Watch Asian Dramas & Movies Online Free — ${CONFIG.site.name}`,
    description: `Browse K-Dramas, C-Dramas, J-Dramas, Thai dramas, and Asian movies in HD on ${CONFIG.site.name}.`,
    type: 'website',
  },
};

export default async function AsiaPage() {
  const initialData = await getAsiaHomeData();
  return <AsiaHomeView initialData={initialData} />;
}
