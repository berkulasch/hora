import { ComponentProps } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { useProfilePhoto } from '@/hooks/useProfilePhoto';

type Props = Omit<ComponentProps<typeof Avatar>, 'uri'> & {
  /** Whose photo to show; falls back to initials until it loads or if there is none. */
  uid?: string | null;
  /** A photo the caller already has; skips the lookup. */
  uri?: string | null;
};

/** An Avatar for places that only know who someone is, not their photo. */
export function UserAvatar({ uid, uri, ...rest }: Props) {
  const fetched = useProfilePhoto(uri ? null : uid);
  return <Avatar uri={uri ?? fetched} {...rest} />;
}
