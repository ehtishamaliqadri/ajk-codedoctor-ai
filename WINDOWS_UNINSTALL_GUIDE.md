# Windows Uninstall Guide — AJK CodeDoctor AI v0.1.0

**Product:** AJK CodeDoctor AI  
**Founder & Original Developer:** Ehtisham Ali Qadri  

---

## 1. Standard Uninstall (Preserves User Scan History)
When AJK CodeDoctor AI is installed using the Windows x64 installer (`AJK-CodeDoctor-AI-Setup-x64.exe` or Inno Setup):

1. Ensure **AJK CodeDoctor AI** is closed.
2. Open **Windows Settings** (`Win + I`) → **Apps** → **Installed apps** (or **Control Panel → Programs and Features**).
3. Search for **AJK CodeDoctor AI**.
4. Click the menu (`...`) and select **Uninstall**.
5. Confirm removal in the uninstaller dialog.

### What Standard Uninstall Removes
- Application executable and bundled runtime files in `%LOCALAPPDATA%\Programs\AJK CodeDoctor AI`
- Start Menu shortcut and Desktop shortcut (if created)
- Windows Installed Apps registry entry

### What Standard Uninstall Preserves
- Your local SQLite scan history database at:
  `%APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite`
- Any HTML, JSON, or CSV reports you manually saved to `Documents` or other user folders.

---

## 2. Optional Full Data Removal
If you wish to permanently remove saved scan history after uninstalling the application:

1. Press `Win + R`, type `%APPDATA%`, and press **Enter**.
2. Delete the folder named **`AJK CodeDoctor AI`**.

Alternatively, before uninstalling, you can clear scan records inside the application under **Scan History → Clear All History**.

---

## 3. Removing the Portable Package
If you used the portable package (`AJK CodeDoctor AI-0.1.0-win.zip`):
1. Close **AJK CodeDoctor AI**.
2. Delete the extracted application folder.
3. Optionally remove `%APPDATA%\AJK CodeDoctor AI` if you also want to delete saved scan history.
