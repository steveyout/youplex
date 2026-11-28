'use client';

import { useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import { alpha } from '@mui/material/styles';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogContent from '@mui/material/DialogContent';

import { toast } from '@/components/snackbar';
import { Iconify } from '@/components/iconify';

// ----------------------------------------------------------------------

const SOCIAL_PLATFORMS = [
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    icon: 'ic:baseline-whatsapp',
    color: '#25D366',
    buildUrl: (url, text) =>
      `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`,
  },
  {
    id: 'x',
    label: 'X / Twitter',
    icon: 'ri:twitter-x-fill',
    color: '#ffffff',
    buildUrl: (url, text) =>
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
  },
  {
    id: 'telegram',
    label: 'Telegram',
    icon: 'ic:baseline-telegram',
    color: '#26A5E4',
    buildUrl: (url, text) =>
      `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
  },
  {
    id: 'facebook',
    label: 'Facebook',
    icon: 'ic:baseline-facebook',
    color: '#1877F2',
    buildUrl: (url) =>
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  },
  {
    id: 'reddit',
    label: 'Reddit',
    icon: 'ic:baseline-reddit',
    color: '#FF4500',
    buildUrl: (url, text) =>
      `https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(text)}`,
  },
];

export function SocialShare({
  title = 'Watch on Youplex',
  subtitle = 'Stream free in HD & 4K on Youplex',
  url: propUrl = '',
  variant = 'bar',
  compact = false,
}) {
  const [currentUrl, setCurrentUrl] = useState(propUrl || '');
  const [copied, setCopied] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setCurrentUrl(propUrl || window.location.href);
      setCanNativeShare(Boolean(navigator?.share));
    }
  }, [propUrl]);

  const shareText = `Watch ${title} free on Youplex`;

  const handleCopy = useCallback(async () => {
    const target = currentUrl || (typeof window !== 'undefined' ? window.location.href : '');
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target);
      setCopied(true);
      toast.success('Link copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to copy link');
    }
  }, [currentUrl]);

  const handleNativeShare = useCallback(async () => {
    const target = currentUrl || (typeof window !== 'undefined' ? window.location.href : '');
    if (!target || !navigator?.share) return;
    try {
      await navigator.share({
        title,
        text: shareText,
        url: target,
      });
    } catch {
      // User dismissed native share sheet
    }
  }, [currentUrl, title, shareText]);

  const openSocial = useCallback(
    (platform) => {
      const target = currentUrl || (typeof window !== 'undefined' ? window.location.href : '');
      if (!target) return;
      const shareUrl = platform.buildUrl(target, shareText);
      window.open(shareUrl, '_blank', 'noopener,noreferrer,width=640,height=520');
    },
    [currentUrl, shareText]
  );

  if (variant === 'bar') {
    return (
      <Stack
        direction="row"
        alignItems="center"
        spacing={0.75}
        flexWrap="wrap"
        useFlexGap
        sx={{
          px: 1.5,
          py: 0.75,
          borderRadius: 2,
          bgcolor: 'rgba(255, 255, 255, 0.05)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          backdropFilter: 'blur(10px)',
          width: 'fit-content',
        }}
      >
        <Typography
          variant="caption"
          sx={{
            color: 'rgba(255, 255, 255, 0.72)',
            fontWeight: 700,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            fontSize: '0.7rem',
            mr: 0.5,
          }}
        >
          Share
        </Typography>

        {SOCIAL_PLATFORMS.map((platform) => (
          <Tooltip key={platform.id} title={`Share on ${platform.label}`}>
            <IconButton
              size="small"
              aria-label={`Share on ${platform.label}`}
              onClick={() => openSocial(platform)}
              sx={{
                width: 32,
                height: 32,
                color: 'rgba(255, 255, 255, 0.85)',
                bgcolor: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                transition: 'all 180ms ease',
                '&:hover': {
                  color: platform.id === 'x' ? '#000000' : '#ffffff',
                  bgcolor: platform.color,
                  borderColor: platform.color,
                  boxShadow: `0 0 14px ${alpha(platform.color, 0.5)}`,
                  transform: 'translateY(-1px)',
                },
              }}
            >
              <Iconify icon={platform.icon} width={17} />
            </IconButton>
          </Tooltip>
        ))}

        <Tooltip title={copied ? 'Copied!' : 'Copy link'}>
          <IconButton
            size="small"
            aria-label="Copy link"
            onClick={handleCopy}
            sx={{
              width: 32,
              height: 32,
              color: copied ? '#22c55e' : 'rgba(255, 255, 255, 0.85)',
              bgcolor: copied ? 'rgba(34, 197, 94, 0.16)' : 'rgba(255, 255, 255, 0.06)',
              border: `1px solid ${copied ? 'rgba(34, 197, 94, 0.45)' : 'rgba(255, 255, 255, 0.1)'}`,
              transition: 'all 180ms ease',
              '&:hover': {
                color: '#ffffff',
                bgcolor: 'rgba(255, 255, 255, 0.18)',
                transform: 'translateY(-1px)',
              },
            }}
          >
            <Iconify icon={copied ? 'solar:check-circle-bold' : 'solar:copy-bold'} width={16} />
          </IconButton>
        </Tooltip>

        {canNativeShare && (
          <Tooltip title="More sharing options">
            <IconButton
              size="small"
              aria-label="Native share"
              onClick={handleNativeShare}
              sx={{
                width: 32,
                height: 32,
                color: 'rgba(255, 255, 255, 0.85)',
                bgcolor: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                transition: 'all 180ms ease',
                '&:hover': {
                  color: '#ffffff',
                  bgcolor: 'rgba(255, 255, 255, 0.18)',
                  transform: 'translateY(-1px)',
                },
              }}
            >
              <Iconify icon="solar:share-bold" width={16} />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
    );
  }

  return (
    <>
      {compact ? (
        <Tooltip title="Share">
          <Button
            size="small"
            variant="outlined"
            onClick={() => setDialogOpen(true)}
            startIcon={<Iconify icon="solar:share-bold" width={16} />}
            sx={{
              height: { xs: 32, sm: 36 },
              color: 'common.white',
              borderColor: alpha('#ffffff', 0.18),
              bgcolor: alpha('#ffffff', 0.04),
              borderRadius: 1.5,
              px: { xs: 1.25, sm: 1.75 },
              textTransform: 'none',
              fontWeight: 600,
              fontSize: { xs: 12, sm: 13 },
              '&:hover': {
                borderColor: alpha('#ffffff', 0.4),
                bgcolor: alpha('#ffffff', 0.12),
              },
            }}
          >
            Share
          </Button>
        </Tooltip>
      ) : (
        <Tooltip title="Share this title">
          <IconButton
            aria-label="Share this title"
            onClick={() => setDialogOpen(true)}
            sx={{
              width: 46,
              height: 46,
              borderRadius: 2,
              color: 'common.white',
              bgcolor: 'rgba(255, 255, 255, 0.1)',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              backdropFilter: 'blur(8px)',
              '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.22)' },
            }}
          >
            <Iconify icon="solar:share-bold" width={20} />
          </IconButton>
        </Tooltip>
      )}

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        maxWidth="xs"
        fullWidth
        sx={{ zIndex: 130000 }}
        PaperProps={{
          sx: {
            borderRadius: 2.5,
            bgcolor: 'rgba(13, 17, 23, 0.96)',
            backdropFilter: 'blur(18px)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            color: 'common.white',
          },
        }}
      >
        <DialogContent sx={{ p: 3 }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }} noWrap>
                Share {title}
              </Typography>
              <Typography variant="caption" sx={{ color: 'rgba(255, 255, 255, 0.6)' }}>
                {subtitle}
              </Typography>
            </Box>
            <IconButton
              size="small"
              aria-label="Close share dialog"
              onClick={() => setDialogOpen(false)}
              sx={{ color: 'rgba(255, 255, 255, 0.7)' }}
            >
              <Iconify icon="mingcute:close-line" width={20} />
            </IconButton>
          </Stack>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 1.25,
              my: 2,
            }}
          >
            {SOCIAL_PLATFORMS.map((platform) => (
              <Button
                key={platform.id}
                onClick={() => openSocial(platform)}
                sx={{
                  flexDirection: 'column',
                  gap: 0.75,
                  py: 1.5,
                  borderRadius: 2,
                  color: 'common.white',
                  bgcolor: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  textTransform: 'none',
                  fontSize: 12,
                  fontWeight: 600,
                  '&:hover': {
                    bgcolor: alpha(platform.color, 0.2),
                    borderColor: alpha(platform.color, 0.65),
                  },
                }}
              >
                <Iconify
                  icon={platform.icon}
                  width={24}
                  sx={{ color: platform.color }}
                />
                {platform.label}
              </Button>
            ))}

            {canNativeShare && (
              <Button
                onClick={handleNativeShare}
                sx={{
                  flexDirection: 'column',
                  gap: 0.75,
                  py: 1.5,
                  borderRadius: 2,
                  color: 'common.white',
                  bgcolor: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  textTransform: 'none',
                  fontSize: 12,
                  fontWeight: 600,
                  '&:hover': {
                    bgcolor: 'rgba(255, 255, 255, 0.14)',
                    borderColor: 'rgba(255, 255, 255, 0.35)',
                  },
                }}
              >
                <Iconify icon="solar:share-bold" width={24} sx={{ color: 'primary.light' }} />
                More Apps
              </Button>
            )}
          </Box>

          <Stack
            direction="row"
            alignItems="center"
            spacing={1}
            sx={{
              p: 1,
              pl: 1.5,
              borderRadius: 1.5,
              bgcolor: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
            }}
          >
            <Typography
              variant="caption"
              noWrap
              sx={{ flexGrow: 1, color: 'rgba(255, 255, 255, 0.72)' }}
            >
              {currentUrl}
            </Typography>
            <Button
              size="small"
              variant="contained"
              onClick={handleCopy}
              startIcon={
                <Iconify icon={copied ? 'solar:check-circle-bold' : 'solar:copy-bold'} width={15} />
              }
              sx={{
                flexShrink: 0,
                textTransform: 'none',
                fontWeight: 700,
                bgcolor: copied ? '#22c55e' : 'primary.main',
                '&:hover': { bgcolor: copied ? '#16a34a' : 'primary.dark' },
              }}
            >
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>
    </>
  );
}
