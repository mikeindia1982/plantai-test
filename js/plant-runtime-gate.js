(()=>{
  const local=["localhost","127.0.0.1","[::1]"].includes(location.hostname);
  const requested=local&&localStorage.getItem("vta-workspace-mode-v01")==="demo"&&new URLSearchParams(location.search).get("r44-storage-test")==="1"&&sessionStorage.getItem("r44-isolated-test")==="yes";
  if(!requested)return;
  // This path is intentionally unavailable on hosted or productive origins.
  document.documentElement.dataset.r44StorageTest="true";
  window.PlantAIPlantView={read:()=>[],ready:false};
})();
