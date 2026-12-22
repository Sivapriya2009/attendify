fetch("/api/me",{credentials:"same-origin"}).then(response=>{
  if(!response.ok){window.location.replace("login.html");return null;}
  return response.json();
}).then(user=>{
  if(!user)return;
  document.body.dataset.role=user.role;
  profileName=user.name;
  $("scanQrButton").hidden=user.role!=="teacher";
  $("overviewQrPanel").hidden=user.role!=="teacher";
  $("profileName").textContent=user.name;
  $("profileRole").textContent=user.role==="teacher"?"Teacher":"Student";
  $("topAvatar").textContent=user.name.split(/\s+/).map(part=>part[0]).join("").slice(0,2).toUpperCase();
  $("topAvatar").setAttribute("aria-label",user.name);
});

const $=id=>document.getElementById(id);
function loadJSON(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
const storedStudents=loadJSON("attendify_students",[]);
const starterRolls=new Set(["IT2026001","IT2026002","CS2026003","EC2026004","IT2026005","ME2026006"]);
let students=Array.isArray(storedStudents)?storedStudents.filter(s=>s&&["name","roll","department","year"].every(k=>typeof s[k]==="string")&&!starterRolls.has(String(s.roll).toUpperCase())):[];
const storedAttendance=loadJSON("attendify_attendance",{});
let attendance=storedAttendance&&typeof storedAttendance==="object"&&!Array.isArray(storedAttendance)?storedAttendance:{};
Object.values(attendance).forEach(records=>{if(records&&typeof records==="object"&&!Array.isArray(records)){starterRolls.forEach(roll=>delete records[roll])}});
let pendingAttendance={};
let profileName="";
const now=new Date();
const todayKey=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
const todayLabel=now.toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"long",year:"numeric"});
$("contextLabel").textContent=todayLabel;$("attendanceDate").textContent=todayLabel;
function saveStudents(){localStorage.setItem("attendify_students",JSON.stringify(students))}
function saveAttendance(){localStorage.setItem("attendify_attendance",JSON.stringify(attendance))}
function escapeHTML(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c])}
function initials(name){return escapeHTML(name.trim().split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,2).join("").toUpperCase())}
function showToast(message){const toast=$("toast");toast.textContent=message;toast.classList.add("show");clearTimeout(showToast.timeout);showToast.timeout=setTimeout(()=>toast.classList.remove("show"),2400)}
function goTo(view){
  document.querySelectorAll(".view").forEach(section=>section.classList.toggle("active",section.id===view));
  document.querySelectorAll(".nav-item[data-view]").forEach(button=>{
    const active=button.dataset.view===view;button.classList.toggle("active",active);
    if(active)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");
  });
  const titles={dashboard:profileName?`Good morning, ${profileName}`:"Good morning",students:"Student directory",attendance:"Daily attendance",reports:"Attendance reports",settings:"Workspace settings"};
  $("pageTitle").textContent=titles[view]||"Attendify";$("sidebar").classList.remove("open");$("menuButton").setAttribute("aria-expanded","false");
  if(view==="students")renderStudents();if(view==="attendance")renderAttendance();if(view==="reports")renderReports();if(view==="dashboard")renderDashboard();
  window.scrollTo({top:0,behavior:"smooth"});
}
document.querySelectorAll("[data-view],[data-go]").forEach(button=>button.addEventListener("click",()=>goTo(button.dataset.view||button.dataset.go)));
$("menuButton").addEventListener("click",()=>{
  const open=$("sidebar").classList.toggle("open");$("menuButton").setAttribute("aria-expanded",String(open));$("menuButton").setAttribute("aria-label",open?"Close navigation":"Open navigation");
});
function studentCell(student){return `<div class="student-name"><span class="mini-avatar">${initials(student.name)}</span>${escapeHTML(student.name)}</div>`}
function getTodayRecords(){const records=attendance[todayKey];return records&&typeof records==="object"?records:{}}
function renderDashboard(){
  $("totalStudents").textContent=students.length;const records=getTodayRecords();
  const present=students.filter(s=>records[s.roll]==="Present").length,absent=students.filter(s=>records[s.roll]==="Absent").length;
  const rate=students.length?Math.round(present/students.length*100):0;$("presentToday").textContent=present;$("absentToday").textContent=absent;$("presentTrend").textContent=`${rate}%`;
  $("presentDetail").textContent=absent?`${absent} marked absent`:"No absences marked";$("classStatus").textContent=Object.keys(records).length?"Recorded":"Ready";
  $("dashboardRegister").innerHTML=students.slice(0,4).map(s=>{
    const status=records[s.roll],detail=status==="Present"?"Present":status==="Absent"?"Absent":"Not marked";
    return `<div class="register-row"><span class="mini-avatar">${initials(s.name)}</span><span><strong>${escapeHTML(s.name)}</strong><small>${escapeHTML(detail)}</small></span></div>`;
  }).join("")||'<p class="muted">Add students to start attendance.</p>';
  renderStudentQrOptions();
}
function renderStudentQrOptions(){
  const select=$("studentQrSelect");
  const selected=select.value;
  select.innerHTML=students.map(s=>`<option value="${escapeHTML(s.roll)}">${escapeHTML(s.name)} · ${escapeHTML(s.roll)}</option>`).join("");
  if(students.some(s=>s.roll===selected))select.value=selected;
  $("showStudentQr").disabled=students.length===0;
  if(!students.some(s=>s.roll===selected)){
    $("studentQrPreview").hidden=true;
    if(studentQrUrl)URL.revokeObjectURL(studentQrUrl);
    studentQrUrl=null;
  }
}
function renderStudents(){
  const query=$("studentSearch").value.trim().toLowerCase();
  const filtered=students.filter(s=>[s.name,s.roll,s.department].some(v=>v.toLowerCase().includes(query)));
  $("studentsTable").innerHTML=filtered.map(s=>`<tr><td>${studentCell(s)}</td><td>${escapeHTML(s.roll)}</td><td>${escapeHTML(s.department)}</td><td>${escapeHTML(s.year)}</td><td><span class="status">Active</span></td><td class="teacher-only"><button class="action-delete" type="button" data-delete="${escapeHTML(s.roll)}">Delete</button></td></tr>`).join("")||(query?'<tr><td colspan="6">No matching students found.</td></tr>':'<tr><td colspan="6">No students added yet. Add a student to begin.</td></tr>');
  $("reportStudents").textContent=students.length;
}
$("studentSearch").addEventListener("input",renderStudents);
$("studentsTable").addEventListener("click",event=>{
  const roll=event.target.dataset.delete;if(!roll)return;
  if(confirm("Delete this student record?")){
    students=students.filter(s=>s.roll!==roll);Object.values(attendance).forEach(records=>{if(records&&typeof records==="object")delete records[roll]});
    saveStudents();saveAttendance();renderStudents();renderDashboard();renderReports();showToast("Student deleted.");
  }
});
const dialog=$("studentDialog");$("addStudentButton").addEventListener("click",()=>dialog.showModal());$("closeDialog").addEventListener("click",()=>dialog.close());$("cancelDialog").addEventListener("click",()=>dialog.close());
$("studentForm").addEventListener("submit",event=>{
  event.preventDefault();const data=Object.fromEntries(new FormData(event.target)),name=data.name.trim(),roll=data.roll.trim();
  if(!name){showToast("Student name cannot be blank.");return}if(!roll){showToast("Roll number cannot be blank.");return}
  if(students.some(s=>s.roll.toLowerCase()===roll.toLowerCase())){showToast("That roll number already exists.");return}
  students.push({name,roll,department:data.department,year:data.year});saveStudents();event.target.reset();dialog.close();renderStudents();renderDashboard();showToast("Student added successfully.");
});
function renderAttendance(){
  const records=getTodayRecords();pendingAttendance={};students.forEach(s=>pendingAttendance[s.roll]=records[s.roll]||"");
  $("attendanceTable").innerHTML=students.map(s=>`<tr><td>${studentCell(s)}</td><td>${escapeHTML(s.roll)}</td><td>${escapeHTML(s.department)}</td><td><select class="attendance-select" data-roll="${escapeHTML(s.roll)}"><option value="" ${pendingAttendance[s.roll]?"":"selected"}>Not marked</option><option ${pendingAttendance[s.roll]==="Present"?"selected":""}>Present</option><option ${pendingAttendance[s.roll]==="Absent"?"selected":""}>Absent</option></select></td></tr>`).join("")||'<tr><td colspan="4">No students available. Add a student to start taking attendance.</td></tr>';
  updateAttendanceSummary();
}
$("attendanceTable").addEventListener("change",event=>{if(event.target.dataset.roll){pendingAttendance[event.target.dataset.roll]=event.target.value;updateAttendanceSummary()}});
function updateAttendanceSummary(){const present=Object.values(pendingAttendance).filter(v=>v==="Present").length,absent=Object.values(pendingAttendance).filter(v=>v==="Absent").length;$("attendanceSummary").textContent=`${present} present · ${absent} absent`}
$("markAllPresent").addEventListener("click",()=>{students.forEach(s=>pendingAttendance[s.roll]="Present");document.querySelectorAll(".attendance-select").forEach(select=>select.value="Present");updateAttendanceSummary()});
$("saveAttendance").addEventListener("click",()=>{
  attendance[todayKey]={};
  students.forEach(s=>{if(pendingAttendance[s.roll]==="Present"||pendingAttendance[s.roll]==="Absent")attendance[todayKey][s.roll]=pendingAttendance[s.roll]});
  if(!Object.keys(attendance[todayKey]).length)delete attendance[todayKey];
  saveAttendance();renderDashboard();renderReports();showToast("Attendance saved in this browser.");
});

const qrDialog=$("qrDialog");
const qrVideo=$("qrVideo");
const qrStatus=$("qrStatus");
let qrStream=null,qrFrame=null,qrDetector=null,qrBusy=false;
let qrDecoderPromise=null,qrLastScan=0;
let studentQrUrl=null;
const qrCanvas=document.createElement("canvas");
const qrContext=qrCanvas.getContext("2d",{willReadFrequently:true});

function stopQrCamera(){
  if(qrFrame!==null)cancelAnimationFrame(qrFrame);
  qrFrame=null;
  if(qrStream)qrStream.getTracks().forEach(track=>track.stop());
  qrStream=null;
  qrVideo.srcObject=null;
}

function markQrStudentPresent(rawValue){
  const roll=String(rawValue).trim();
  const student=students.find(s=>s.roll.toLowerCase()===roll.toLowerCase());
  if(!student){
    qrStatus.textContent=`No student found for “${roll}”. Scan a QR containing the student's roll number.`;
    return false;
  }
  pendingAttendance[student.roll]="Present";
  const select=Array.from(document.querySelectorAll(".attendance-select")).find(item=>item.dataset.roll===student.roll);
  if(select)select.value="Present";
  updateAttendanceSummary();
  qrStatus.textContent=`${student.name} marked present. Save the register to record attendance.`;
  showToast(`${student.name} marked present.`);
  stopQrCamera();
  return true;
}

async function scanQrFrame(){
  if(!qrStream||(!qrDetector&&!window.jsQR)||qrBusy)return;
  const timestamp=performance.now();
  if(timestamp-qrLastScan<120){
    qrFrame=requestAnimationFrame(scanQrFrame);
    return;
  }
  qrLastScan=timestamp;
  qrBusy=true;
  try{
    let value;
    if(qrDetector){
      const codes=await qrDetector.detect(qrVideo);
      value=codes[0]?.rawValue;
    }else if(qrVideo.videoWidth&&qrVideo.videoHeight){
      const scale=Math.min(1,640/qrVideo.videoWidth);
      qrCanvas.width=Math.round(qrVideo.videoWidth*scale);
      qrCanvas.height=Math.round(qrVideo.videoHeight*scale);
      qrContext.drawImage(qrVideo,0,0,qrCanvas.width,qrCanvas.height);
      const frame=qrContext.getImageData(0,0,qrCanvas.width,qrCanvas.height);
      value=window.jsQR(frame.data,frame.width,frame.height,{inversionAttempts:"dontInvert"})?.data;
    }
    if(value)markQrStudentPresent(value);
  }catch(error){
    qrStatus.textContent=`QR scan error: ${error.message}`;
    stopQrCamera();
  }finally{
    qrBusy=false;
    if(qrStream)qrFrame=requestAnimationFrame(scanQrFrame);
  }
}

function loadQrDecoder(){
  if(window.jsQR)return Promise.resolve();
  if(qrDecoderPromise)return qrDecoderPromise;
  qrDecoderPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
    script.async=true;
    script.onload=()=>window.jsQR?resolve():reject(new Error("QR decoding library did not initialize."));
    script.onerror=()=>reject(new Error("Could not load QR decoding library."));
    document.head.appendChild(script);
  }).catch(error=>{
    qrDecoderPromise=null;
    throw error;
  });
  return qrDecoderPromise;
}

async function startQrCamera(){
  qrStatus.textContent="Starting camera…";
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){
    qrStatus.textContent="Camera access requires HTTPS or localhost. You can enter the scanned roll number below.";
    return;
  }
  try{
    if("BarcodeDetector" in window){
      try{
        const formats=await BarcodeDetector.getSupportedFormats();
        if(formats.includes("qr_code"))qrDetector=new BarcodeDetector({formats:["qr_code"]});
      }catch{
        qrDetector=null;
      }
    }
    if(!qrDetector){
      qrStatus.textContent="Loading QR scanner…";
      await loadQrDecoder();
    }
    qrStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    qrVideo.srcObject=qrStream;
    await qrVideo.play();
    qrStatus.textContent="Camera ready. Point it at a student's QR code.";
    qrFrame=requestAnimationFrame(scanQrFrame);
  }catch(error){
    stopQrCamera();
    qrStatus.textContent=error.name==="NotAllowedError"
      ?"Camera permission was denied. Allow camera access or enter the roll number below."
      :error.message==="Could not load QR decoding library."
        ?"Could not load the QR scanner. Check your internet connection or enter the roll number below."
        :`Could not start the camera: ${error.message}`;
  }
}

$("scanQrButton").addEventListener("click",()=>{
  if(document.body.dataset.role!=="teacher")return;
  openQrScanner();
});
function openQrScanner(){
  if(document.body.dataset.role!=="teacher")return;
  qrDialog.showModal();
  startQrCamera();
}
$("overviewScanQr").addEventListener("click",openQrScanner);
$("closeQrDialog").addEventListener("click",()=>qrDialog.close());
qrDialog.addEventListener("close",stopQrCamera);
$("qrManualForm").addEventListener("submit",event=>{
  event.preventDefault();
  markQrStudentPresent($("qrManualValue").value);
});
$("showStudentQr").addEventListener("click",async()=>{
  const roll=$("studentQrSelect").value;
  if(!roll)return;
  const student=students.find(s=>s.roll===roll);
  if(!student)return;
  const caption=$("studentQrCaption");
  const button=$("showStudentQr");
  button.disabled=true;
  caption.textContent="Generating student QR…";
  try{
    const response=await fetch(`/api/student-qr/${encodeURIComponent(roll)}`,{credentials:"same-origin"});
    if(!response.ok)throw new Error(response.status===401?"Sign in again to generate student QR codes.":"Could not generate the student QR code.");
    const blob=await response.blob();
    if(studentQrUrl)URL.revokeObjectURL(studentQrUrl);
    studentQrUrl=URL.createObjectURL(blob);
    $("studentQrImage").src=studentQrUrl;
    $("studentQrImage").alt=`QR code for ${student.name}, roll number ${student.roll}`;
    caption.textContent=`${student.name} · ${student.roll}`;
    $("studentQrPreview").hidden=false;
  }catch(error){
    caption.textContent=error.message;
    $("studentQrPreview").hidden=false;
  }finally{
    button.disabled=students.length===0;
  }
});

function renderReports(){
  const records=getTodayRecords(),present=students.filter(s=>records[s.roll]==="Present").length,absent=students.filter(s=>records[s.roll]==="Absent").length;
  const rate=students.length?Math.round(present/students.length*100):0;$("reportStudents").textContent=students.length;$("reportPresent").textContent=present;$("reportAbsent").textContent=absent;$("reportRate").textContent=`${rate}%`;
  $("progressFill").style.width=`${rate}%`;$("progressFill").parentElement.setAttribute("aria-valuenow",String(rate));$("reportText").textContent=Object.keys(records).length?`${present} present · ${absent} absent`:"No attendance saved yet.";
}
$("exportCsv").addEventListener("click",()=>{
  const records=getTodayRecords(),rows=[["Name","Roll Number","Department","Year","Today's Attendance"],...students.map(s=>[s.name,s.roll,s.department,s.year,records[s.roll]||"Not marked"])];
  const safeCell=value=>{let text=String(value);if(/^[=+\-@]/.test(text))text=`'${text}`;return `"${text.replace(/"/g,'""')}"`};
  const csv=rows.map(row=>row.map(safeCell).join(",")).join("\n"),blob=new Blob([csv],{type:"text/csv"}),url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download=`attendify-attendance-${todayKey}.csv`;link.click();URL.revokeObjectURL(url);showToast("CSV report exported.");
});
$("logoutButton").addEventListener("click",async()=>{await fetch("/api/logout",{method:"POST",credentials:"same-origin"});window.location.replace("login.html")});
renderDashboard();renderStudents();renderAttendance();renderReports();

// Class QR: show server attendance on the dashboard
const classQrLink=document.createElement("a");
classQrLink.href="/class-qr.html";classQrLink.textContent="Class QR (students scan)";
classQrLink.style.cssText="position:fixed;right:16px;bottom:16px;z-index:50;padding:14px 18px;border-radius:12px;background:#4666e5;color:#fff;font-weight:700;text-decoration:none";
document.body.appendChild(classQrLink);
async function syncClassAttendance(){
  const response=await fetch("/api/class-status",{credentials:"same-origin"});
  if(!response.ok)return;
  const data=await response.json();
  if(!data.active)return;
  const records=attendance[todayKey]||(attendance[todayKey]={});
  const scanned=new Set(data.present.map(s=>s.roll));
  students.forEach(s=>{
    const roll=s.roll.toUpperCase();
    if(scanned.has(roll))records[s.roll]="Present";
    else if(!records[s.roll])records[s.roll]="Absent";
  });
  saveAttendance();renderDashboard();renderReports();
}
syncClassAttendance();setInterval(syncClassAttendance,5000);
