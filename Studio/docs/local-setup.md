# Arranque local de Studio

Studio y OpenMU se ejecutan como dos procesos. Studio usa Bun 1.4.2 en esta prueba. OpenMU usa .NET SDK 10.0.302 y PostgreSQL 17.11. El panel de OpenMU escucha en `127.0.0.1:8090` y Studio en `127.0.0.1:8091`.

## Desde la carpeta de entrega

Abre la raíz del repositorio de entrega, o extrae el ZIP en una carpeta nueva. Encontrarás `Studio/`, `OpenMU/` y `manifest.json`. Necesitas Git, PowerShell 7 y las dependencias de arriba. Studio puede iniciar sin los recursos del cliente de juego. Consulta [Recursos del panel](resources.md) para agregarlos desde tu propia instalación.

1. Si usas el ZIP, comprueba su SHA-256 con `Get-FileHash -Algorithm SHA256` y ejecuta `./Studio/tools/package-local.ps1 -Verify -Archive <ruta-del-zip>` desde la carpeta extraída.
2. Con una copia nueva del repositorio [MUnique/OpenMU](https://github.com/MUnique/OpenMU), reconstruye el árbol de fuentes aplicando el parche. Ejecuta estos comandos desde la raíz de la entrega.

   ```powershell
   $release = Get-Content -LiteralPath ./manifest.json -Raw | ConvertFrom-Json
   $patch = (Resolve-Path -LiteralPath ./OpenMU/studio-openmu.patch).Path
   git clone https://github.com/MUnique/OpenMU.git OpenMU-fuente
   git -C OpenMU-fuente switch --detach $release.openMuBase
   git -C OpenMU-fuente apply --check --index --whitespace=nowarn $patch
   git -C OpenMU-fuente apply --index --whitespace=nowarn $patch
   if ($LASTEXITCODE -ne 0 -or (git -C OpenMU-fuente write-tree) -cne $release.openMuTree) {
       throw 'La fuente de OpenMU difiere del paquete.'
   }
   ```

3. Usa `OpenMU-fuente` en «Preparar OpenMU» y `Studio` en «Preparar Studio». Inicializa una base PostgreSQL nueva como parte del ensayo.

MUnique, sven-n y los colaboradores de OpenMU mantienen el servidor, el panel original y la documentación en la que se apoya Studio. La licencia MIT de OpenMU está en `OpenMU/LICENSE`.

## Preparar OpenMU

1. Usa el árbol reconstruido desde el manifiesto de la entrega.
2. Restaura y compila Startup en una carpeta nueva. Ejecuta estos comandos en la raíz de OpenMU.

   ```powershell
   $project = 'src/Startup/MUnique.OpenMU.Startup.csproj'
   dotnet restore $project /p:ci=true -m:1 /nodeReuse:false
   dotnet publish $project -c Release --no-restore -o ./publish-local /p:ci=true -m:1 /nodeReuse:false /p:UseSharedCompilation=false
   ```

3. Prepara una base PostgreSQL local vacía. Usa **ConnectionSettings.xml** para los roles de cada contexto y conserva **appsettings.json**, el manifiesto de recursos estáticos y **wwwroot** en la salida de Startup. Define `ASPNETCORE_URLS=http://127.0.0.1:8090`, `OPENMU_LISTEN_LOOPBACK_ONLY=1` y `AdminPanel__Mcp__Enabled=true`. Usa `OPENMU_ADMIN_USER` y `OPENMU_ADMIN_PASSWORD` para el acceso inicial. Desde la carpeta de salida inicia `dotnet MUnique.OpenMU.Startup.dll -gameservers:0 -resolveIP:loopback`. OpenMU inicializa la base vacía con Season 6 Episode 3. En **Setup** comprueba la versión inicializada y en **Servers** verifica Server 0.
4. En **API Keys** del administrador original crea una clave **Operator** para Studio. En el campo de grupos de herramientas pega esta lista y copia la clave mostrada una sola vez. Los editores que requieren Administrator usan la sesión del panel original. Para un ensayo de consulta usa también `AdminPanel__Mcp__ReadOnly=true`.

   ```text
   accounts_search,accounts_get,characters_get,players_list,players_get,players_teleport,players_give_item,players_set_level,characters_update,characters_add_item,config_describe,config_query,config_get
   ```

## Preparar Studio

1. En la carpeta de Studio, crea `state` y `logs`, y copia [local.example.json](../examples/local.example.json) a `state/local.json`. Completa el acceso local, la clave Operator y la ruta de PowerShell en esa copia.
2. Desde la raíz de Studio ejecuta `bun run console/server.ts`. Abre [Studio](http://127.0.0.1:8091/studio/), entra con el acceso local y abre [OpenMU](http://127.0.0.1:8090/login) para las herramientas que pidan Administrator.
3. Ejecuta `bun test ./console` en la carpeta Studio. Comprueba Cuentas, Configuración del mundo y Operación en el navegador. La consulta del catálogo debe listar los Items y mapas de Season 6. **Herramientas de OpenMU** abre Setup, logs y demás utilidades en el panel original.

El ensayo de arranque extrajo Studio desde Git y usó una base creada desde cero por el inicializador de OpenMU. Generó datos y accesos de prueba en su propio directorio y usó puertos de loopback separados de la partida. Comprobó el catálogo, la sesión Administrator y Setup. Los clientes del juego y los recursos de distribución tienen su propio paso de instalación y verificación.
