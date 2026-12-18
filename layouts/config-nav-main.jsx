import { paths } from '@/routes/paths';
import { Iconify } from '@/components/iconify';

// ----------------------------------------------------------------------

export const navData = [
  {
    title: 'Home',
    path: '/',
    icon: <Iconify width={22} icon="proicons:home" />,
  },
  {
    title: 'Search',
    path: paths.search,
    icon: <Iconify width={22} icon="ic:round-search" />,
  },
  {
    title: 'Movies',
    path: paths.movies,
    icon: <Iconify width={22} icon="fluent:movies-and-tv-20-regular" />,
  },
  {
    title: 'Tv',
    path: paths.tv,
    icon: <Iconify width={22} icon="iconoir:tv" />,
  },
  {
    title: 'Anime',
    path: paths.anime,
    icon: <Iconify width={22} icon="solar:star-shine-bold-duotone" />,
  },
  {
    title: 'Asia',
    path: paths.asia,
    icon: <Iconify width={22} icon="solar:globus-bold-duotone" />,
  },
  {
    title: 'Live TV',
    path: paths.liveTv,
    icon: <Iconify width={22} icon="solar:tv-bold-duotone" />,
  },
  {
    title: 'Embed',
    path: paths.embed,
    icon: <Iconify width={22} icon="solar:code-square-bold-duotone" />,
  },
  {
    title: 'App',
    path: paths.app,
    icon: <Iconify width={22} icon="ant-design:android-filled" />,
  },
  {
    title: 'Library',
    path: paths.bookmarks,
    icon: <Iconify width={22} icon="solar:bookmark-square-minimalistic-bold-duotone" />,
    children: [
      {
        subheader: '',
        items: [
          {
            title: 'Bookmarks',
            path: paths.bookmarks,
            icon: <Iconify width={20} icon="solar:bookmark-bold-duotone" />,
          },
          {
            title: 'Watch History',
            path: paths.history,
            icon: <Iconify width={20} icon="solar:history-bold-duotone" />,
          },
        ],
      },
    ],
  },
  {
    title: 'Community',
    path: paths.discord,
    icon: <Iconify width={22} icon="solar:users-group-two-rounded-bold-duotone" />,
    children: [
      {
        subheader: '',
        items: [
          {
            title: 'Android App (APK)',
            path: paths.app,
            icon: <Iconify width={20} icon="ant-design:android-filled" />,
          },
          {
            title: 'Telegram',
            path: paths.telegram,
            icon: <Iconify width={20} icon="logos:telegram" />,
          },
          {
            title: 'Discord',
            path: paths.discord,
            icon: <Iconify width={20} icon="ic:round-discord" />,
          },
          {
            title: 'Torrents',
            path: paths.torrents,
            icon: <Iconify width={20} icon="arcticons:torrents-csv-android" />,
          },
          {
            title: 'Embed API',
            path: paths.embed,
            icon: <Iconify width={20} icon="solar:code-square-bold-duotone" />,
          },
        ],
      },
    ],
  },
];
