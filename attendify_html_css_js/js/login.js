async function checkSession(){
  const response=await fetch("/api/me",{credentials:"same-origin"});
  if(response.ok)window.location.replace("index.html");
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
    const result=await response.json();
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
