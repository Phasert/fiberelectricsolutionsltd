import "server-only";
import { getAdminFirestore } from "@/lib/firebase/admin";

/** Legacy: files flagged by the retired media-library gallery stay publicly servable so old links keep working. */
export async function isPublishedGalleryMedia(mediaId:string){const document=await getAdminFirestore().collection("media").doc(mediaId).get();return document.exists&&document.data()?.status==="Ready"&&document.data()?.galleryPublished===true}
