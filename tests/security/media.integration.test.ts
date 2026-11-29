import {describe,expect,it} from "vitest";
import sharp from "sharp";
import {Timestamp} from "firebase-admin/firestore";
import {POST as uploadRoute} from "../../app/api/admin/media/route";
import {GET as publicMediaRoute} from "../../app/media/[id]/[variant]/route";
import {cleanupAbandonedMedia,deleteEditorialMedia,findMediaReferences,getMediaRecord,listAdminMedia,readEditorialDerivative,readEditorialMedia,updateMediaMetadata,uploadEditorialMedia} from "../../lib/media/repository";
import {getPublicMediaUrl} from "../../lib/media/public-repository";
import {validateEditorialImage} from "../../lib/media/image-validation";
import {getAdminFirestore,getAdminStorage} from "../../lib/firebase/admin";
const actor="phase-d2-test-admin";
const image=async(width=4,height=5,format:"png"|"jpeg"|"webp"="png")=>new Uint8Array(await sharp({create:{width,height,channels:3,background:{r:120,g:20,b:40}}})[format]().toBuffer());
const metadata={alt:"Emulator editorial image",caption:"Phase D2 test media",category:"Combined"as const,projectId:null,roles:["general"]as const};
async function upload(name=`editorial-${Date.now()}.png`){return uploadEditorialMedia({bytes:await image(),mimeType:"image/png",originalName:name,metadata},actor)}
describe("Phase D2 editorial media",()=>{
 it("rejects untrusted upload requests before authentication",async()=>{const response=await uploadRoute(new Request("http://localhost:3000/api/admin/media",{method:"POST",headers:{origin:"https://attacker.example"}}));expect(response.status).toBe(403)});
 it("fully decodes valid images and rejects mismatched, oversized and decompression-risk input",async()=>{const bytes=await image(8,9);await expect(validateEditorialImage({bytes,mimeType:"image/png",originalName:"sample.png"})).resolves.toMatchObject({width:8,height:9,pixelCount:72});await expect(validateEditorialImage({bytes,mimeType:"image/jpeg",originalName:"fake.jpg"})).rejects.toThrow("MEDIA_SIGNATURE_INVALID");await expect(validateEditorialImage({bytes,mimeType:"image/png",originalName:"large.png",maxBytes:10})).rejects.toThrow("MEDIA_SIZE_INVALID");await expect(validateEditorialImage({bytes,mimeType:"image/png",originalName:"pixels.png",maxPixels:20})).rejects.toThrow("MEDIA_DIMENSIONS_INVALID")});
 it("stores a metadata-free private original and optimized versioned derivatives",async()=>{const id=await upload(),record=await getMediaRecord(id);expect(record).toMatchObject({schemaVersion:2,status:"Ready",width:4,height:5,kind:"editorial-image"});expect(record!.storagePath).toMatch(/^editorial\/private\/originals\//);expect(record!.derivatives[0].storagePath).toMatch(/^editorial\/public\/derivatives\//);expect(await sharp((await readEditorialMedia(id)).bytes).metadata()).not.toHaveProperty("exif");const derivative=await readEditorialDerivative(id,"sm");expect(derivative.mimeType).toBe("image/webp");await updateMediaMetadata(id,{alt:"Updated alternative text",caption:"Updated caption"},actor);expect((await listAdminMedia()).find(item=>item.id===id)).toMatchObject({alt:"Updated alternative text"});await deleteEditorialMedia(id,actor);expect(await getMediaRecord(id)).toMatchObject({status:"Deleted",storagePath:null,derivatives:[]})});
 it("uses the best available versioned derivative without upscaling small images",async()=>{const id=await upload(),record=await getMediaRecord(id);expect(record!.derivatives.map(item=>item.variant)).toEqual(["sm"]);expect(await getPublicMediaUrl(id,"lg")).toBe(`/media/${id}/sm?v=${record!.version}`);await deleteEditorialMedia(id,actor)});
 it("serves legacy gallery links until an administrator deletes the unreferenced file", async () => {
   const id = await upload("legacy-gallery.png");
   await updateMediaMetadata(id, { galleryPublished: true }, actor);
   const url = await getPublicMediaUrl(id, "sm");
   const request = () => publicMediaRoute(new Request(`http://localhost${url}`), { params: Promise.resolve({ id, variant: "sm" }) });
   try {
     expect(url).toMatch(/^\/media\//);
     expect((await request()).status).toBe(200);
     await deleteEditorialMedia(id, actor);
     expect((await request()).status).toBe(404);
   } finally {
     if ((await getMediaRecord(id))?.status !== "Deleted") await deleteEditorialMedia(id, actor);
   }
 });
 it("serves derivatives only for currently published references",async()=>{const id=await upload(),record=await getMediaRecord(id),projectId=`d2-public-${Date.now()}`,db=getAdminFirestore();await db.collection("projects").doc(projectId).set({status:"Published",gallery:[{mediaId:id}]});await db.collection("mediaReferences").doc(id).set({references:[`projects/${projectId}:gallery`]});const url=`http://localhost/media/${id}/sm?v=${record!.version}`,response=await publicMediaRoute(new Request(url),{params:Promise.resolve({id,variant:"sm"})});expect(response.status).toBe(200);expect(response.headers.get("cache-control")).toContain("immutable");expect((await publicMediaRoute(new Request(url,{headers:{"if-none-match":response.headers.get("etag")!}}),{params:Promise.resolve({id,variant:"sm"})})).status).toBe(304);await db.collection("projects").doc(projectId).update({status:"Draft"});expect((await publicMediaRoute(new Request(url),{params:Promise.resolve({id,variant:"sm"})})).status).toBe(404);await db.collection("mediaReferences").doc(id).delete();await db.collection("projects").doc(projectId).delete();await deleteEditorialMedia(id,actor)});
 it("prevents deletion while a legacy content record references media",async()=>{const id=await upload(),ref=getAdminFirestore().collection("siteContent").doc(`phase-d2-${id}`);await ref.set({status:"Published",published:{heroImageId:id}});expect(await findMediaReferences(id)).toContain(`siteContent/${ref.id}`);await expect(deleteEditorialMedia(id,actor)).rejects.toThrow("MEDIA_IN_USE");await ref.delete();await deleteEditorialMedia(id,actor)});
 it("cleans abandoned work into an audited tombstone",async()=>{const db=getAdminFirestore(),ref=db.collection("media").doc(),path=`editorial/private/pending/${ref.id}/test.upload`;await ref.set({kind:"editorial-image",status:"Pending",temporaryPath:path,updatedAt:Timestamp.fromMillis(0)});await getAdminStorage().bucket().file(path).save(Buffer.from("test"));expect(await cleanupAbandonedMedia(new Date())).toBeGreaterThanOrEqual(1);expect((await ref.get()).data()).toMatchObject({status:"Deleted",deletedBy:"cleanup"})});
 it("fails closed when live mode is disabled",async()=>{const emulator=process.env.FIREBASE_STORAGE_EMULATOR_HOST;delete process.env.FIREBASE_STORAGE_EMULATOR_HOST;process.env.EDITORIAL_MEDIA_LIVE_ENABLED="false";await expect(upload()).rejects.toThrow("LIVE_STORAGE_NOT_APPROVED");process.env.FIREBASE_STORAGE_EMULATOR_HOST=emulator});
});
