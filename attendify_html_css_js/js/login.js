function connectionHelp(){
  const wrongServer=window.location.protocol==="file:"||(window.location.port&&window.location.port!=="5000");
  const startCommand=".venv/bin/python app.py";
  if(wrongServer)return `Open this app through Flask, not Live Server: run ${startCommand} in the project folder, then visit http://127.0.0.1:5000/login.html.`;
  return `Attendify's Flask server is not responding. Run ${startCommand} in the project folder, then reload this page.`;
}

async function checkSession(){
  const error=document.getElementById("loginError");
  try{
    const response=await fetch("/api/me",{credentials:"same-origin"});
    if(response.ok){window.location.replace("index.html");return;}
    if(response.status===404)error.textContent=connectionHelp();
  }catch{
    error.textContent=connectionHelp();
  }
}
checkSession();

const loginTab=document.getElementById("loginTab");
const signupTab=document.getElementById("signupTab");
const loginPanel=document.getElementById("loginPanel");
const signupPanel=document.getElementById("signupPanel");

function showAuthTab(tab){
  const signup=tab==="signup";
  loginTab.classList.toggle("active",!signup);signupTab.classList.toggle("active",signup);
  loginTab.setAttribute("aria-selected",String(!signup));signupTab.setAttribute("aria-selected",String(signup));
  loginPanel.hidden=signup;signupPanel.hidden=!signup;
}
loginTab.addEventListener("click",()=>showAuthTab("login"));
signupTab.addEventListener("click",()=>showAuthTab("signup"));

function setupPasswordToggle(buttonId,inputId){
  const button=document.getElementById(buttonId),input=document.getElementById(inputId);
  button.addEventListener("click",()=>{
    const show=input.type==="password";input.type=show?"text":"password";
    button.textContent=show?"Hide":"Show";button.setAttribute("aria-label",show?"Hide password":"Show password");button.setAttribute("aria-pressed",String(show));
  });
}
setupPasswordToggle("togglePassword","password");
setupPasswordToggle("toggleSignupPassword","signupPassword");

async function submitCredentials(url,payload,form,error){
  error.textContent="";
  if(!form.checkValidity()){error.textContent="Complete all fields correctly.";return;}
  try{
    const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify(payload)});
    const contentType=response.headers.get("content-type")||"";
    if(!contentType.includes("application/json")){
      const staticServer=window.location.protocol==="file:"||(window.location.port&&!["5000","80","443"].includes(window.location.port));
      error.textContent=staticServer
        ?connectionHelp()
        :response.status>=500
        ?`The Flask server returned an error (HTTP ${response.status}). Check the terminal running app.py for details.`
        :connectionHelp();
      return;
    }
    let result;
    try{result=await response.json()}catch{
      error.textContent="The Flask server returned invalid JSON. Restart it with .venv/bin/python app.py and try again.";
      return;
    }
    if(!response.ok){error.textContent=result.error||"Unable to continue.";return;}
    window.location.replace("index.html");
  }catch{error.textContent="Could not reach the server. Please try again."}
}

document.getElementById("loginForm").addEventListener("submit",event=>{
  event.preventDefault();
  submitCredentials("/api/login",{email:document.getElementById("email").value,password:document.getElementById("password").value},event.currentTarget,document.getElementById("loginError"));
});
document.getElementById("signupForm").addEventListener("submit",event=>{
  event.preventDefault();
  submitCredentials("/api/signup",{name:document.getElementById("signupName").value,email:document.getElementById("signupEmail").value,password:document.getElementById("signupPassword").value},event.currentTarget,document.getElementById("signupError"));
});
