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
    msrp?: number | null;
    currency: string;    // e.g. 'USD'
    marketPriceUsd: number;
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
    stockPhotoUrl: string | null;      // clean brand/reference render — preferred on the shelf
    collectorsCount: number;
    wishlistCount: number;
    reviewCount: number;
    ratingCount: number;
    ratingAverage: number; // on a 1.0–10.0 scale
    ratingDistribution: {
      1: number; 2: number; 3: number; 4: number; 5: number;
      6: number; 7: number; 8: number; 9: number; 10: number;
    };
    photoCount: number;
  };

  createdAt: number;   // Unix ms
  updatedAt: number;   // Unix ms
};

export type ReviewStatus = 'published' | 'removed';

export type ReviewAuthor = {
  uid: string;
  username: string;
  displayName: string;
  photoURL?: string;
};

// Stored at /reviews/{reviewId} — publicly readable by signed-in users.
export type Review = {
  id: string;
  userId: string;
  watchId: string;
  rating: number;       // 1–10, whole numbers only
  title: string;
  review: string;
  photos: string[];     // Supabase Storage public URLs
  status: ReviewStatus;
  createdAt: number;
  updatedAt: number;
  /** Populated only by queries that join `profiles` (e.g. fetchReviewsForWatch). */
  author?: ReviewAuthor;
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
  powerReserve?: number | null;
  description?: string | null;
  categories?: string[];
  complications?: string[];
  confidence?: number;
  notes?: string | null;
};

export type WatchIdentificationResult = {
  attributes: WatchIdentificationAttributes;
  searchQuery: string;
  matches: Watch[];
};

// Stored at /users/{uid}/collection/{itemId} — owner-only read/write.
export type CollectionItem = {
  id: string;
  watchId: string;
  addedAt: number;
  collectionId?: string;

  photos: WatchPhoto[];
  coverPhotoId?: string;
  /** A community photo the owner picked as their personal display image for this
   * watch (Collection card / Watch Detail hero). Takes precedence over coverPhotoId
   * when set; cleared automatically if the owner picks one of their own photos instead.
   * Never affects the canonical catalog image or any other user's collection.
   * selectedPhotoId is the source CommunityPhoto's stable id — used to check the
   * selection is still valid/approved and to render a "Current Cover" indicator
   * without relying on fragile URL string equality. selectedPhotoUrl stays the
   * primary render source since it's cheap to show in a grid of many watches
   * without joining against community_photos per card. */
  selectedPhotoUrl?: string;
  selectedPhotoId?: string;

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
  displayName: string;
  photoURL?: string;
  bio?: string;
  location?: string;
  createdAt: number;

  followersCount?: number;
  followingCount?: number;
};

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
  followedAt: number;
};

// Stored at /groups/{groupId} — public groups only in this pass.
export type Group = {
  id: string;
  name: string;
  description?: string;
  coverPhotoUrl?: string | null;
  visibility: 'public'; // reserved for future 'private'/'invite'
  creatorId: string;
  memberCount: number;
  postCount: number;
  pinnedPostId?: string | null;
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
  likesCount?: number;
  commentsCount?: number;
  createdAt: number;
};

export type CollectionDisplaySettings = {
  showValue: boolean;
  showPrices: boolean;
  showGroups: boolean;
  compactHeader: boolean;
  defaultView: 'grid' | 'list' | 'orbital';
  minimalMode: boolean;
  preferStockPhotos: boolean;
};
