export type WatchCategory =
  | 'Dive'
  | 'Dress'
  | 'Chronograph'
  | 'GMT'
  | 'Field'
  | 'Pilot'
  | 'Racing'
  | 'Moonphase'
  | 'Worldtimer';

// Stored at /watchCatalog/{slug} — readable by signed-in users.
// Community members can create new entries via submitWatchCatalog (rules-validated).
// Admin seed scripts and Cloud Functions can also write.
export type Watch = {
  id: string;
  slug: string;          // human-readable document ID (= id)

  // Basic info
  brand: string;
  collection?: string;   // watch line / family, e.g. "Speedmaster"
  model: string;
  collectionLabel?: string | null;
  reference: string;
  nickname?: string | null;
  description?: string;
  categories?: WatchCategory[];
  releaseYear?: number;
  discontinued: boolean;
  submittedBy?: string;  // uid of community member who added this watch

  price: {
    /** Official manufacturer retail price, if ever known — a distinct concept
     * from marketPriceUsd below. Nothing currently populates this. */
    msrp?: number | null;
    currency: string;    // e.g. 'USD'
    /** The canonical single numeric price shown on Watch Detail. Populated
     * either from the AI's raw estimate or from a user's "Edit details"
     * correction — `source` below records which, so the UI never mislabels
     * a manually-entered value as an AI estimate or vice versa. */
    marketPriceUsd: number;
    /** Absent on older catalog rows written before this distinction existed
     * — treat missing as unknown-provenance, not as "AI estimate". */
    source?: 'user' | 'ai_estimate';
  };

  specifications: {
    movementType?: string;         // e.g. "Automatic", "Manual-winding", "Quartz"
    caliber?: string | null;
    caseMaterial?: string;
    bezelMaterial?: string;
    crystal?: string;
    dialColor?: string;
    bracelet?: string;
    clasp?: string;
    diameter?: number;             // mm
    lugToLug?: number;             // mm
    thickness?: number;            // mm
    lugWidth?: number;             // mm
    waterResistance?: number;      // meters
    powerReserve?: number;         // hours
    jewels?: number;
    frequency?: string;
    weight?: string;
  };

  community: {
    communityPhotoUrl: string | null;  // null until an admin approves a photo
    collectorsCount: number;
    wishlistCount: number;
    reviewCount: number;
    ratingAverage: number;         // 0–10 scale
    ratingCount: number;           // total ratings submitted
    ratingDistribution: Record<'0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10', number>;
    photoCount: number;
  };

  createdAt: number;   // Unix ms
  updatedAt: number;   // Unix ms
};

export type ReviewStatus = 'published' | 'removed';

// Stored at /reviews/{reviewId} — publicly readable by signed-in users.
export type Review = {
  id: string;
  userId: string;
  watchId: string;
  rating: number;       // 0–10
  title: string;
  review: string;
  photos: string[];     // Supabase Storage public URLs
  status: ReviewStatus;
  createdAt: number;
  updatedAt: number;
  // Joined from profiles when listing reviews for a watch.
  authorUsername?: string;
  authorDisplayName?: string;
  authorPhotoURL?: string;
};

export type CommunityPhotoStatus = 'pending' | 'approved' | 'rejected';

// Stored at /communityPhotos/{photoId} — submitted by users, approved by admins.
export type CommunityPhoto = {
  id: string;
  userId: string;
  watchId: string;
  imageUrl: string;
  status: CommunityPhotoStatus;
  uploadedAt: number;
};

export type WatchPhoto = {
  id: string;
  uri: string;      // Supabase Storage public URL
  addedAt: number;
};

export type WatchCondition = 'new' | 'excellent' | 'good' | 'fair' | 'poor';
export type WarrantyStatus = 'active' | 'expired' | 'none';
export type WishlistPriority = 'high' | 'medium' | 'low';

/** Attributes extracted from a watch photo by the vision service. */
export type WatchIdentificationAttributes = {
  brand?: string | null;
  model?: string | null;
  reference?: string | null;
  collection?: string | null;
  dialColor?: string | null;
  caseMaterial?: string | null;
  bezelType?: string | null;
  bezelMaterial?: string | null;
  bracelet?: string | null;
  crystal?: string | null;
  movementType?: string | null;
  caliber?: string | null;
  diameter?: number | null;
  waterResistance?: number | null;
  description?: string | null;
  categories?: string[];
  complications?: string[];
  confidence?: number;
  notes?: string | null;
  estimatedPriceUsd?: number | null;
};

export type WatchIdentificationResult = {
  attributes: WatchIdentificationAttributes;
  searchQuery: string;
  /** Genuinely the same watch — see isExactCatalogMatch. Safe to resolve to
   * automatically; never a merely-similar watch. */
  matches: Watch[];
};

export const CURRENCY_OPTIONS = ['USD', 'EUR', 'GBP', 'CHF', 'JPY'] as const;
export type CurrencyCode = (typeof CURRENCY_OPTIONS)[number];

// Stored at /users/{uid}/collection/{itemId} — owner-only read/write.
export type CollectionItem = {
  id: string;
  watchId: string;
  addedAt: number;
  collectionId?: string;

  photos: WatchPhoto[];
  coverPhotoId?: string;
  /** A `community_photos.id` this owner explicitly chose as their personal
   * cover for this watch — takes priority over `coverPhotoId` wherever a
   * cover is resolved. `undefined` means no explicit selection was made. */
  selectedCommunityPhotoId?: string;

  purchaseDate?: number;
  purchasePriceUsd?: number;
  condition?: WatchCondition;
  warrantyStatus?: WarrantyStatus;
  hasBoxAndPapers?: boolean;
  notes?: string;

  isPublic?: boolean;
  likesCount?: number;
};

// Stored at /users/{uid}/wishlist/{itemId} — owner-only read/write.
export type WishlistItem = {
  id: string;
  watchId: string;
  addedAt: number;
  priority?: WishlistPriority;
  targetPriceUsd?: number;
  notes?: string;

  isPublic?: boolean;
  likesCount?: number;
};

// Stored at /users/{uid}/userCollections/{collectionId} — owner-only read/write.
export type UserCollection = {
  id: string;
  name: string;
  description?: string;
  icon: string;
  color: string;
  coverPhotoUri?: string;

  createdAt: number;
  pinned?: boolean;

  isPublic?: boolean;
  followersCount?: number;
  likesCount?: number;
};

// Stored at /users/{uid}/portfolioSnapshots/{date} — daily value snapshots.
export type PortfolioSnapshot = {
  date: string;
  value: number;
  watchCount: number;
  recordedAt: number;
};

export type UserProfile = {
  uid: string;
  username: string;
  /** Once true the username is permanent (enforced in the database). */
  usernameLocked?: boolean;
  displayName: string;
  photoURL?: string;
  bio?: string;
  location?: string;
  createdAt: number;

  followersCount?: number;
  followingCount?: number;

  /** How this collector presents their shelf; visitors see it this way. */
  shelfView?: ShelfViewMode;

  /** Privacy settings (see supabase/profile_privacy.sql). */
  privacy?: ProfilePrivacy;
};

export type ProfilePrivacy = {
  /** Only mutual followers can see the shelf. */
  isPrivate: boolean;
  /** Visitors who can see the shelf also see its estimated value. */
  showShelfValue: boolean;
  /** Visitors who can see the shelf also see the wishlist. */
  showWishlist: boolean;
};

/** Shelf presentation: grid, orbit or showcase (the default). */
export type ShelfViewMode = 'grid' | 'orbital' | 'showcase';

export type SocialPost = {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  content: string;
  watchId?: string;
  imageUrl?: string | null;
  likesCount?: number;
  commentsCount?: number;
  createdAt: number;
};

// Stored at /posts/{postId}/likes/{uid} — doc id = liker's uid.
export type Like = {
  uid: string;
  createdAt: number;
};

// Stored at /posts/{postId}/comments/{commentId}.
export type Comment = {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  content: string;
  createdAt: number;
};

export type FollowingEntry = {
  uid: string;
  username: string;
  displayName: string;
  photoURL?: string;
  followedAt: number;
};

export type NotificationType =
  | 'follow'
  | 'like'
  | 'comment'
  | 'room_join'
  | 'room_like'
  | 'room_comment';

export type AppNotification = {
  id: string;
  userId: string;
  actorId: string;
  actorUsername: string;
  actorDisplayName: string;
  actorPhotoURL?: string;
  type: NotificationType;
  postId?: string;
  groupId?: string;
  groupName?: string;
  readAt?: number;
  createdAt: number;
};

// A room: a private, invite-code-only group. Only members can read it.
export type Group = {
  id: string;
  name: string;
  description?: string;
  visibility: 'public' | 'private';
  /** Only meaningful to members; share it to let guests join. */
  inviteCode: string;
  creatorId: string;
  /** The room's picture, set by its host. Falls back to the monogram crest. */
  photoURL?: string;
  memberCount: number;
  postCount: number;
  createdAt: number;
};

export type GroupMemberRole = 'admin' | 'member';

// Stored at /groups/{groupId}/members/{uid} — doc id = member's uid.
export type GroupMember = {
  uid: string;
  username: string;
  displayName: string;
  role: GroupMemberRole;
  joinedAt: number;
};

// Stored at /groups/{groupId}/posts/{postId}.
export type GroupPost = {
  id: string;
  groupId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  content: string;
  imageUrl?: string | null;
  /** A watch picture forwarded into the room from elsewhere in the app. */
  shared?: SharedWatchPhoto | null;
  likesCount?: number;
  commentsCount?: number;
  createdAt: number;
};

/** A watch picture forwarded into a room: what it shows and whose it is. */
export type SharedWatchPhoto = {
  photoUrl: string;
  watchId: string;
  /** "Brand Model", as shown on the card. */
  label: string;
  /** The collector whose picture it is, when known. */
  ownerId?: string | null;
  /** Shown while sending only; the server stamps the stored name from ownerId. */
  ownerUsername?: string | null;
};

export type ShelfSort = 'recent' | 'value' | 'brand';

export type CollectionDisplaySettings = {
  showGroups: boolean;
  defaultView: ShelfViewMode;
  minimalMode: boolean;
  /** Order of the owner's shelf. Unset = recently added first. */
  sort?: ShelfSort;
};
