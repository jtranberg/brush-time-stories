import { useEffect, useState } from "react";
import { api, authorization } from "./utils/storyAccess";

export default function StoryImage({ src, staff = false, ...props }) {
  const [image, setImage] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let url;
    if (!src || new URL(src).origin !== new URL(api).origin) return;
    fetch(src + (staff ? "?view=staff" : ""), {
      headers: authorization(staff), signal: controller.signal, redirect: "error",
    }).then(response => {
      if (!response.ok) throw new Error("Page unavailable");
      return response.blob();
    }).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setImage({ src, url });
    }).catch(() => {
      if (!controller.signal.aborted) setImage(null);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, staff]);
  return <img {...props} src={image?.src === src ? image?.url : undefined} />;
}
