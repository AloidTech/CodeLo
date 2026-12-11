let submissionsFolder = null;

function SetSubmissionsFolder(folder) {
  submissionsFolder = folder || null;
  const display = document.getElementById("folder-display");
  if (display) {
    display.textContent = submissionsFolder || "No Folder Selected";
  }
  if (submissionsFolder) {
    localStorage.setItem("submissions-folder", submissionsFolder);
  } else {
    localStorage.removeItem("submissions-folder");
  }
  window.dispatchEvent(new CustomEvent("codelo-folder-changed"));
}

if (!!localStorage.getItem("submissions-folder")) {
  submissionsFolder = localStorage.getItem("submissions-folder");
  document.getElementById("folder-display").textContent = submissionsFolder;
}

async function ChooseFolder() {
  console.time("choose-folder-total");
  const folder = await window.api.chooseFolder();
  console.timeEnd("choose-folder-total");
  if (folder) {
    SetSubmissionsFolder(folder);
  }
}

function OpenFolder() {
  if (!submissionsFolder) return;
  window.api.openFolder(submissionsFolder);
}

function ChooseFile(id) {
  const input = document.getElementById(id + "-input");
  input.click();
}

function SetFileInputs() {
  const fileInputs = document.querySelectorAll(".file-select-input");
  fileInputs.forEach((input) => {
    input.addEventListener("change", () => {
      const id = input.id.replace("-input", "");
      const btn = document.getElementById(id + "-btn");
      if (input.files.length > 1) {
        btn.textContent = `${input.files.length} files selected`;
      } else {
        btn.textContent =
          input.files[0]?.name ??
          (input.multiple ? "Select files" : "Select a file");
      }
    });
  });
}
SetFileInputs();
