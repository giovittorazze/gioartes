export type AtelierMediaItem = {
  id: string;
  type: "image" | "video" | "vimeo";
  src: string;
  alt?: string;
  hash?: string;
  poster?: string;
};



export type AtelierPost = {
  id: string;
  title: string;
  description?: string;
  publishedAt: string;
  author: string;
  media: AtelierMediaItem[];
  likesCount?: number;
  commentsCount?: number;
};

export type AtelierComment = {
  id: string;
  postId: string;
  userId: string;
  authorName: string;
  authorAvatar: string;
  content: string;
  createdAt: string;
};

export type AtelierEngagementState = {
  likesCountByPost: Record<string, number>;
  likedPostIds: string[];
  commentsByPost: Record<string, AtelierComment[]>;
};

export type AtelierPostMedia =
  | { id: string; type: "image"; src: string; alt?: string }
  | { id: string; type: "video"; src: string; alt?: string }
  | { id: string; type: "vimeo"; src: string; alt?: string; hash?: string };
