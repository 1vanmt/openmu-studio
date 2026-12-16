# Installing Studio locally

[Versión en español](local-setup.md)

Studio is an admin panel for OpenMU Season 6. It runs as a separate process next to OpenMU. Studio needs Bun 1.4.2 or later. OpenMU needs .NET SDK 10.0.302 and PostgreSQL 17. OpenMU listens on `127.0.0.1:8090` by default and Studio on `127.0.0.1:8091`. Both stay on loopback.

Studio depends on changes to OpenMU that ship with it as `OpenMU/studio-openmu.patch`. These changes add admin endpoints and MCP tools. With a stock OpenMU, most Studio tools refuse to run and point you to the original panel.

## From the release folder

Extract the ZIP into a new folder. It contains `Studio/`, `OpenMU/` and `manifest.json`. On Windows you need Git, PowerShell (Windows PowerShell 5.1 or PowerShell 7) and the dependencies above. On Linux, see [Linux and macOS](#linux-and-macos). Studio can start without the game client art. See [Panel resources](resources.md) to add it from your own install.

1. Check the ZIP. Run `Get-FileHash -Algorithm SHA256` on it, then run `./Studio/tools/package-local.ps1 -Verify -Archive <zip path>` from the extracted folder.
2. Rebuild the OpenMU source tree from a fresh clone of [MUnique/OpenMU](https://github.com/MUnique/OpenMU). Run these commands from the release folder.

   ```powershell
   $release = Get-Content -LiteralPath ./manifest.json -Raw | ConvertFrom-Json
   $patch = (Resolve-Path -LiteralPath ./OpenMU/studio-openmu.patch).Path
   git clone https://github.com/MUnique/OpenMU.git OpenMU-source
   git -C OpenMU-source switch --detach $release.openMuBase
   git -C OpenMU-source apply --check --index --whitespace=nowarn $patch
   git -C OpenMU-source apply --index --whitespace=nowarn $patch
   if ($LASTEXITCODE -ne 0 -or (git -C OpenMU-source write-tree) -cne $release.openMuTree) {
       throw 'The OpenMU source does not match the release.'
   }
   ```

3. Use `OpenMU-source` for "Set up OpenMU" and `Studio` for "Set up Studio".

MUnique, sven-n and the OpenMU contributors maintain the server, the original admin panel and the documentation Studio builds on. OpenMU's MIT license is in `OpenMU/LICENSE`.

## Set up OpenMU

1. Restore and publish Startup into a new folder. Run these commands from the OpenMU root.

   ```powershell
   $project = 'src/Startup/MUnique.OpenMU.Startup.csproj'
   dotnet restore $project /p:ci=true -m:1 /nodeReuse:false
   dotnet publish $project -c Release --no-restore -o ./publish-local /p:ci=true -m:1 /nodeReuse:false /p:UseSharedCompilation=false
   ```

2. Prepare an empty local PostgreSQL database and set its roles in **ConnectionSettings.xml**. Set `ASPNETCORE_URLS=http://127.0.0.1:8090`, `OPENMU_LISTEN_LOOPBACK_ONLY=1` and `AdminPanel__Mcp__Enabled=true`. Set `OPENMU_ADMIN_USER` and `OPENMU_ADMIN_PASSWORD` for the first sign-in. From the publish folder run `dotnet MUnique.OpenMU.Startup.dll -gameservers:0 -resolveIP:loopback`. OpenMU initializes the empty database with Season 6 Episode 3. Check the version in **Setup** and Server 0 in **Servers**.
3. In the original panel, open **API Keys** and create an **Operator** key for Studio. Paste this list into the tool groups field and copy the key, which is shown only once. Editors that need Administrator use your panel session instead.

   ```text
   accounts_search,accounts_get,characters_get,players_list,players_get,players_teleport,players_give_item,players_set_level,characters_update,characters_add_item,config_describe,config_query,config_get,accounts_set_state,castle_siege_get
   ```

   `accounts_set_state` lets Studio lift only the temporary bans it created once they expire. OpenMU changes nothing if the account is no longer TemporarilyBanned. `castle_siege_get` is read-only and feeds the Castle Siege page.

## Set up Studio

1. In the Studio folder run `powershell -ExecutionPolicy Bypass -File tools/setup-local.ps1`. It asks for the OpenMU Administrator user, its password and the Operator key without echoing them. It creates `state`, `logs` and `state/local.json` in UTF-8 without BOM. If OpenMU does not listen on 8090, add `-OpenMuPort <port>`. With `-ServerName "<name>"` Studio shows your server's name in the sidebar and the tab title; you can also change `ServerName` in `state/local.json` later. It never overwrites an existing `state/local.json`.
2. From the Studio folder run `bun run console/server.ts` and open [Studio](http://127.0.0.1:8091/studio/). Sign in with your OpenMU Administrator user and password: Studio checks them with OpenMU and opens both sessions at once; the password you type in that form is not stored. If your user has two-factor sign-in, Studio then asks for the code from your authenticator app (or a recovery code). The user in `state/local.json` is the local emergency access for when OpenMU is down. **That file does store the OpenMU Administrator password in plain text** (`AdminPassword`, written by `setup-local.ps1`): protect it like a password and do not share it. If you change that password in OpenMU or in Administrators, update `AdminPassword` and restart Studio; Studio does not rewrite the file. While it holds the old password, the local access still opens Studio, but after OpenMU refuses it Studio stops trying it (for 15 minutes after the first refusal, until a restart after the second) so your user is not locked out, and says so when you sign in. If the OpenMU session is ever missing, a small "OpenMU not connected" button appears in the corner and opens a sign-in card without leaving Studio. Sessions survive a Studio restart for 8 hours (only a hash of each one is kept in `state/studio-sessions.json`). To sign everyone out, change the local access or delete that file and restart Studio. Each Studio session is bound to the OpenMU Administrator who opened it: Studio asks OpenMU before every change and at least once a minute while reading, and ends the session if that user was deleted, lost the Administrator role, or changed their password or second factor. Changes made in Administrators also end that user's Studio sessions at once.
3. Run `bun test ./console` in the Studio folder. Check Accounts, World configuration and Operation in the browser.
4. Optional, to start OpenMU from Studio when it is down: add `"openMuStart": {"script": "C:\\path\\start-openmu.ps1"}` to `state/local.json` with the absolute path of your start script, then restart Studio. The script must refuse to start when OpenMU is already running. Studio also checks: if the panel port (8090) or the game ports (44405 and 45901 by default; change them with `"ports": [...]`) answer, it won't run the script. With `"openMuStop": {"script": "..."}`, Stop and Restart also appear. They only work with the OpenMU session open and 0 players online.

Server logs, Plugins and content, and Administrators (with API keys) are now in Studio's menu. Studio opens the OpenMU page only for two-factor setup and for the rare tasks listed on Home.

## Linux and macOS

Studio runs the same way on Linux. Every change is tested on Ubuntu and Windows, and CI also sets Studio up and starts it on Linux. macOS uses the same steps, but nobody has tested it there yet.

1. **Install the dependencies.** Install Bun 1.4.2 or later from [bun.sh](https://bun.sh), Git, .NET SDK 10.0.302 and PostgreSQL 17. You don't need PowerShell.
2. **Check the release ZIP.** Run `sha256sum` on the ZIP and compare it with the release notes. After you extract it, this command checks every file against `manifest.json`. Run it from the release folder:

   ```sh
   bun -e 'const m=await Bun.file("manifest.json").json();let bad=0;for(const f of m.files){const h=new Bun.CryptoHasher("sha256").update(await Bun.file(f.path).arrayBuffer()).digest("hex");if(h!==f.sha256){bad++;console.log("Mismatch:",f.path)}}console.log(bad?"FAILED":"Verified "+m.files.length+" files")'
   ```

3. **Rebuild the patched OpenMU source.** Studio needs the OpenMU changes in `OpenMU/studio-openmu.patch`. Stock OpenMU builds and Docker images don't have them. Run these commands from the release folder:

   ```sh
   base=$(bun -e 'console.log((await Bun.file("manifest.json").json()).openMuBase)')
   tree=$(bun -e 'console.log((await Bun.file("manifest.json").json()).openMuTree)')
   git clone https://github.com/MUnique/OpenMU.git OpenMU-source
   git -C OpenMU-source switch --detach "$base"
   git -C OpenMU-source apply --index --whitespace=nowarn "$PWD/OpenMU/studio-openmu.patch"
   test "$(git -C OpenMU-source write-tree)" = "$tree" && echo 'OpenMU source matches the release.'
   ```

   Then follow "Set up OpenMU" above. The `dotnet` commands are the same on Linux. Set the environment variables with `export`.
4. **Set up Studio.** In the Studio folder, run `sh tools/setup-local.sh`. It takes the same choices as the Windows script: `--openmu-port <port>`, `--server-name "<name>"` and `--admin-user <user>`. It asks for the password and the key without echoing them, and it never overwrites an existing `state/local.json`. It creates that file readable only by you (mode 600). Start Studio with `bun run console/server.ts`.
5. **Keep Studio running.** Use a systemd service so Studio survives a reboot. Here is an example `/etc/systemd/system/openmu-studio.service`; change the user and the paths to match your server:

   ```ini
   [Unit]
   Description=OpenMU Studio
   After=network.target

   [Service]
   User=openmu
   WorkingDirectory=/opt/mu-studio/Studio
   ExecStart=/home/openmu/.bun/bin/bun run console/server.ts
   Restart=on-failure

   [Install]
   WantedBy=multi-user.target
   ```

6. **Open Studio from your PC.** Studio and OpenMU listen only on `127.0.0.1`, and that is on purpose. On a VPS, open an SSH tunnel with `ssh -L 8091:127.0.0.1:8091 -L 8090:127.0.0.1:8090 you@your-server`. Then open [http://127.0.0.1:8091/studio/](http://127.0.0.1:8091/studio/) on your PC. Don't expose port 8091 to the internet.
7. **Start and stop OpenMU from Studio (optional).** On Linux the scripts are `.sh` files, and Studio runs them with `/bin/sh`. Add `"openMuStart": {"script": "/opt/openmu/start-openmu.sh"}` and, if you like, `"openMuStop": {"script": "/opt/openmu/stop-openmu.sh"}`. The start script must refuse to start when OpenMU is already running, and it must leave OpenMU running in the background, for example `systemctl --user start openmu` or `nohup dotnet MUnique.OpenMU.Startup.dll ... &`.

Not on Linux yet: the isolated recovery drill in Operation needs Windows, so Studio hides it on Linux. Operation shows each service as running when its port answers. Studio and OpenMU in Docker containers are not covered yet.

## Tips for Windows

- **Use a short path**, for example `C:\src\mu-studio` and `C:\src\openmu`. In very deep folders Git and the compiler can silently miss OpenMU files.
- **Bun does not need to be on PATH.** Call it by its full path, for example `C:\path\to\bun.exe run console/server.ts`.
- **Save `state/local.json` as UTF-8 without BOM.** Bun cannot read it with a BOM. The setup script already does this.
- **Another OpenMU port.** Studio reaches OpenMU on `127.0.0.1` at `ServicePorts.game` in `state/local.json` (8090 when missing). Studio itself must stay on 8091, because the patched endpoints only accept requests from that origin.
- **Database port.** If PostgreSQL does not use 5432, change it in the published `ConnectionSettings.xml` and add `"ServicePorts": {"database": <port>}` to `state/local.json`, so Operation shows it running.
- **Republishing OpenMU** copies `ConnectionSettings.xml` from the source again. Keep a copy of yours and restore it afterwards.
- **Game art.** The release has no client art. Copy icons and maps from your install as [Panel resources](resources.md) explains.
