import {describe,expect,it} from "vitest";
import sharp from "sharp";
import {createProject,deleteProject,updateProject} from "../../lib/projects/repository";
import {deleteEditorialMedia,getMediaRecord,uploadEditorialMedia} from "../../lib/media/repository";
import {getAdminFirestore,getAdminStorage} from "../../lib/firebase/admin";
const actor="phase-d2-concurrency-admin";
const metadata={alt:"Concurrency image",caption:"",category:"Electrical"as const,projectId:null,roles:["project-gallery"]as const};
async function upload(){const bytes=new Uint8Array(await sharp({create:{width:12,height:10,channels:3,background:"#77233a"}}).png().toBuffer());return uploadEditorialMedia({bytes,mimeType:"image/png",originalName:"concurrency.png",metadata},actor)}
describe("Phase D2 media lifecycle failures and concurrency",()=>{
 it("records a recoverable failure and removes the private temporary object",async()=>{const before=Date.now();await expect(uploadEditorialMedia({bytes:new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]),mimeType:"image/png",originalName:"broken.png",metadata},actor)).rejects.toThrow();const snapshot=await getAdminFirestore().collection("media").where("createdBy","==",actor).get(),failed=snapshot.docs.find(doc=>doc.data().status==="Failed"&&doc.data().createdAt.toMillis()>=before);expect(failed?.data()).toMatchObject({failureCode:"MEDIA_SIGNATURE_INVALID",temporaryPath:null});const [files]=await getAdminStorage().bucket().getFiles({prefix:`editorial/private/pending/${failed!.id}/`});expect(files).toHaveLength(0)});
 it("serializes simultaneous attachment and deletion so no published record has deleted media",async()=>{const mediaId=await upload(),slug=`d2-race-${Date.now()}`,base={title:"D2 concurrency project",slug,category:"Electrical"as const,summary:"Concurrency validation for editorial reference safety.",location:"",period:"",status:"Draft"as const,featured:false,gallery:[],coverMediaId:null},projectId=await createProject(base,actor),gallery=[{mediaId,alt:"Concurrency image",caption:"",order:0}];const results=await Promise.allSettled([updateProject(projectId,{...base,status:"Published",gallery,coverMediaId:mediaId},actor),deleteEditorialMedia(mediaId,actor)]);expect(results.filter(result=>result.status==="fulfilled")).toHaveLength(1);const project=await getAdminFirestore().collection("projects").doc(projectId).get(),media=await getMediaRecord(mediaId);expect(!(project.data()?.status==="Published"&&media?.status==="Deleted")).toBe(true);if(project.exists)await deleteProject(projectId,actor);if((await getMediaRecord(mediaId))?.status!=="Deleted")await deleteEditorialMedia(mediaId,actor)});
 it("reports active usage and permits deletion after an index entry becomes stale", async () => {
   const mediaId = await upload();
   const projectId = await createProject({ title: "Reference test project", slug: `reference-test-${mediaId.toLowerCase()}`, gallery: [{ mediaId, order: 0 }] }, actor);
   const db = getAdminFirestore();
   try {
     await expect(deleteEditorialMedia(mediaId, actor)).rejects.toMatchObject({
       message: "MEDIA_IN_USE",
       usages: [{ label: "Project: Reference test project (Draft)", href: `/admin/projects/${projectId}` }],
     });
     expect((await getMediaRecord(mediaId))?.status).toBe("Ready");
     await db.collection("projects").doc(projectId).update({ gallery: [] });
     await deleteEditorialMedia(mediaId, actor);
     expect((await getMediaRecord(mediaId))?.status).toBe("Deleted");
   } finally {
     await deleteProject(projectId, actor);
     await db.collection("mediaReferences").doc(mediaId).delete();
   }
 });
});
