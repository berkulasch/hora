import { watchCardTitle } from '@/components/WatchCard';
import { createPost, newPostRef } from '@/services/social';
import { Watch } from '@/types';

export async function shareWatchToCommunity(input: {
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  watch: Watch;
  imageUrl: string | null;
  isNewToCatalog?: boolean;
}): Promise<void> {
  const title = watchCardTitle(input.watch);
  const prefix = input.isNewToCatalog ? 'Added a new watch to the catalog' : 'Shared a watch';
  const content = `${prefix}: ${input.watch.brand} ${title} (${input.watch.reference})`;

  const ref = newPostRef();
  await createPost(ref, {
    authorId: input.authorId,
    authorUsername: input.authorUsername,
    authorDisplayName: input.authorDisplayName,
    content,
    watchId: input.watch.id,
    imageUrl: input.imageUrl,
  });
}
