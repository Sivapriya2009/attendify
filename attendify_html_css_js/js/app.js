fetch("/api/me",{credentials:"same-origin"}).then(response=>{
  if(!response.ok){window.location.replace("login.html");return null;}
  return response.json();
}).then(user=>{
  if(!user)return;
  $("profileName").textContent=user.name;
  $("profileRole").textContent="Teacher";
  $("topAvatar").textContent=user.name.split(/\s+/).map(part=>part[0]).join("").slice(0,2).toUpperCase();
  $("topAvatar").setAttribute("aria-label",user.name);
});

const starterStudents=[
  {name:"Aarav Kumar",roll:"IT2026001",department:"Information Technology",year:"1st Year"},
  {name:"Diya Sharma",roll:"IT2026002",department:"Information Technology",year:"1st Year"},
  {name:"Rohan Patel",roll:"CS2026003",department:"Computer Science",year:"1st Year"},
  {name:"Meera Nair",roll:"EC2026004",department:"Electronics & Communication",year:"1st Year"},
  {name:"Ishaan Das",roll:"IT2026005",department:"Information Technology",year:"1st Year"},
  {name:"Ananya Rao",roll:"ME2026006",department:"Mechanical Engineering",year:"1st Year"}
];
const $=id=>document.getElementById(id);
function loadJSON(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
const storedStudents=loadJSON("attendify_students",starterStudents);
let students=Array.isArray(storedStudents)?storedStudents.filter(s=>s&&["name","roll","department","year"].every(k=>typeof s[k]==="string")):starterStudents;
const storedAttendance=loadJSON("attendify_attendance",{});
let attendance=storedAttendance&&typeof storedAttendance==="object"&&!Array.isArray(storedAttendance)?storedAttendance:{};
let pendingAttendance={};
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
  const titles={dashboard:"Good morning, Maya",students:"Student directory",attendance:"Daily attendance",reports:"Attendance reports",settings:"Workspace settings"};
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
}
function renderStudents(){
  const query=$("studentSearch").value.trim().toLowerCase();
  const filtered=students.filter(s=>[s.name,s.roll,s.department].some(v=>v.toLowerCase().includes(query)));
  $("studentsTable").innerHTML=filtered.map(s=>`<tr><td>${studentCell(s)}</td><td>${escapeHTML(s.roll)}</td><td>${escapeHTML(s.department)}</td><td>${escapeHTML(s.year)}</td><td><span class="status">Active</span></td><td class="teacher-only"><button class="action-delete" type="button" data-delete="${escapeHTML(s.roll)}">Delete</button></td></tr>`).join("")||'<tr><td colspan="6">No matching students found.</td></tr>';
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
  const records=getTodayRecords();pendingAttendance={};students.forEach(s=>pendingAttendance[s.roll]=records[s.roll]||"Present");
  $("attendanceTable").innerHTML=students.map(s=>`<tr><td>${studentCell(s)}</td><td>${escapeHTML(s.roll)}</td><td>${escapeHTML(s.department)}</td><td><select class="attendance-select" data-roll="${escapeHTML(s.roll)}"><option ${pendingAttendance[s.roll]!=="Absent"?"selected":""}>Present</option><option ${pendingAttendance[s.roll]==="Absent"?"selected":""}>Absent</option></select></td></tr>`).join("")||'<tr><td colspan="4">Add students to start taking attendance.</td></tr>';
  updateAttendanceSummary();
}
$("attendanceTable").addEventListener("change",event=>{if(event.target.dataset.roll){pendingAttendance[event.target.dataset.roll]=event.target.value;updateAttendanceSummary()}});
function updateAttendanceSummary(){const present=Object.values(pendingAttendance).filter(v=>v==="Present").length,absent=Object.values(pendingAttendance).filter(v=>v==="Absent").length;$("attendanceSummary").textContent=`${present} present · ${absent} absent`}
$("markAllPresent").addEventListener("click",()=>{students.forEach(s=>pendingAttendance[s.roll]="Present");document.querySelectorAll(".attendance-select").forEach(select=>select.value="Present");updateAttendanceSummary()});
$("saveAttendance").addEventListener("click",()=>{
  attendance[todayKey]={};students.forEach(s=>attendance[todayKey][s.roll]=pendingAttendance[s.roll]||"Present");saveAttendance();renderDashboard();renderReports();showToast("Attendance saved in this browser.");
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
