import { supabase } from "./supabase";

export interface CommentLikesState {
  counts: Record<string, number>;
  likedIds: string[];
}

export async function fetchCommentLikes(
  commentIds: string[],
  currentUserId?: string | null
): Promise<CommentLikesState> {
  if (commentIds.length === 0) {
    return { counts: {}, likedIds: [] };
  }

  const { data, error } = await supabase
    .from("comment_likes")
    .select("comment_id, user_id")
    .in("comment_id", commentIds);

  if (error || !data) {
    return { counts: {}, likedIds: [] };
  }

  const counts: Record<string, number> = {};
  const likedSet = new Set<string>();

  for (const row of data) {
    const cid = String(row.comment_id);
    counts[cid] = (counts[cid] ?? 0) + 1;
    if (currentUserId && String(row.user_id) === String(currentUserId)) {
      likedSet.add(cid);
    }
  }

  return {
    counts,
    likedIds: Array.from(likedSet),
  };
}

export async function toggleCommentLike(params: {
  commentId: string;
  userId: string;
  currentlyLiked: boolean;
}): Promise<{ ok: boolean; liked: boolean }> {
  const { commentId, userId, currentlyLiked } = params;

  if (!userId) {
    return { ok: false, liked: currentlyLiked };
  }

  if (currentlyLiked) {
    const { error } = await supabase
      .from("comment_likes")
      .delete()
      .eq("comment_id", commentId)
      .eq("user_id", userId);

    return { ok: !error, liked: error ? true : false };
  }

  const { error } = await supabase
    .from("comment_likes")
    .insert({ comment_id: commentId, user_id: userId });

  return { ok: !error, liked: error ? false : true };
}
