export type MobileShareResult = 'shared' | 'aborted' | 'fallback';

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    mobile?: boolean;
  };
}

export function isMobileShareEnvironment(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  if (typeof navigator.share !== 'function') {
    return false;
  }

  const uaData = (navigator as NavigatorWithUAData).userAgentData;
  if (typeof uaData?.mobile === 'boolean') {
    return uaData.mobile;
  }

  const hasCoarseTouch =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches &&
    navigator.maxTouchPoints > 0;

  return hasCoarseTouch || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function isShareAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

export async function tryMobileShareUrl(url: string): Promise<MobileShareResult> {
  if (!isMobileShareEnvironment()) {
    return 'fallback';
  }

  try {
    await navigator.share({
      title: 'Fractal Explorer',
      text: 'マンデルブロ & ジュリア集合のこの座標を見てみよう',
      url,
    });
    return 'shared';
  } catch (error) {
    return isShareAbortError(error) ? 'aborted' : 'fallback';
  }
}

export async function tryMobileSharePng(
  blob: Blob,
  filename: string,
): Promise<MobileShareResult> {
  if (!isMobileShareEnvironment() || typeof navigator.canShare !== 'function') {
    return 'fallback';
  }

  try {
    const file = new File([blob], filename, { type: 'image/png' });
    if (!navigator.canShare({ files: [file] })) {
      return 'fallback';
    }
    await navigator.share({
      title: 'Fractal Explorer',
      files: [file],
    });
    return 'shared';
  } catch (error) {
    return isShareAbortError(error) ? 'aborted' : 'fallback';
  }
}
