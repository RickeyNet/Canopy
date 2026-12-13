/** A picture sent with a prompt: base64 `data` without the `data:` prefix. */
export interface AiImage {
  mediaType: "image/png" | "image/jpeg";
  data: string;
}
