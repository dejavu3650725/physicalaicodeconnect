const {load,render}=require('./load.cjs'); const fs=require('fs');
const FILES=['block_start.js','block_flow.js','block_judgement.js','block_calc.js','block_variable.js','block_looks.js','block_moving.js','block_sound.js','block_text.js','block_func.js',
 'block_ai_utilize_video.js@AI_UTILIZE_BLOCK.video','block_ai_utilize_media_pipe.js','block_ai_utilize_gesture_recognition.js@AI_UTILIZE_BLOCK.gestureRecognition','block_ai_utilize_pose_landmarker.js@AI_UTILIZE_BLOCK.poseLandmarker','block_ai_utilize_face_landmarker.js@AI_UTILIZE_BLOCK.faceLandmarker','block_ai_utilize_object_detector.js@AI_UTILIZE_BLOCK.objectDetector','block_ai_utilize_audio.js@AI_UTILIZE_BLOCK.audio','block_ai_utilize_tts.js@AI_UTILIZE_BLOCK.tts','block_ai_utilize_translate.js@AI_UTILIZE_BLOCK.translate','block_ai_learning.js',
 'hardware/block_hamster.js@Hamster','hardware/block_hamster_s.js@HamsterS','hardware/block_byrobot_drone_8.js@byrobot_drone_8','hardware/block_byrobot_drone_4.js@byrobot_drone_4','hardware/block_byrobot_drone_3_10.js@byrobot_drone_3_10'];
const out={};
for(const f of FILES){ const [file,g]=f.split('@'); let r; try{ r=load(file, g?(ctx)=>g.split('.').reduce((a,k)=>a[k],ctx.Entry):null);}catch(e){console.error('FAIL',file,String(e).slice(0,150));continue;}
  const ids=Object.keys(r.blocks||{}); console.error(file,ids.length);
  for(const id of ids){ try{ out[id]={file,...render(id,r.blocks[id],r.tmpl)}; }catch(e){} } }
fs.writeFileSync(__dirname + '/out/real.json',JSON.stringify(out));
