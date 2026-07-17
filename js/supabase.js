// js/supabase.js
// SETUP.md의 "Supabase 설정" 단계를 먼저 진행한 뒤 아래 두 값을 채워주세요.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://rdqomkxmpduxcpjpoumu.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJkcW9ta3htcGR1eGNwanBvdW11Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyNjM4NTIsImV4cCI6MjA5OTgzOTg1Mn0.Rs6AuKdFI3Hy4k6nqImmi3a1Uyi1aWrV3Ri1qGWtRqw";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export const AVATAR_BUCKET = "avatars";

// 크롭된 이미지 Blob을 업로드하고 public URL을 반환합니다.
export async function uploadAvatar(uid, blob) {
  const path = `${uid}.jpg`;
  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  // 캐시 무효화를 위해 타임스탬프 쿼리 추가
  return `${data.publicUrl}?t=${Date.now()}`;
}
