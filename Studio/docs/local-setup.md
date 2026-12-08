# Arranque local de Studio

Studio y OpenMU se ejecutan como dos procesos. Studio usa Bun 1.4.2 en esta prueba. OpenMU usa .NET SDK 10.0.302 y PostgreSQL 17.11. El panel de OpenMU escucha en `127.0.0.1:8090` y Studio en `127.0.0.1:8091`.

## Desde la carpeta de entrega

Abre la raíz del repositorio de entrega, o extrae el ZIP en una carpeta nueva. Encontrarás `Studio/`, `OpenMU/` y `manifest.json`. Necesitas Git, PowerShell (5.1 de Windows o 7) y las dependencias de arriba. [English version](local-setup.en.md). Studio puede iniciar sin los recursos del cliente de juego. Consulta [Recursos del panel](resources.md) para agregarlos desde tu propia instalación.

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
   accounts_search,accounts_get,characters_get,players_list,players_get,players_teleport,players_give_item,players_set_level,characters_update,characters_add_item,config_describe,config_query,config_get,accounts_set_state,castle_siege_get
   ```

   `accounts_set_state` permite que Studio levante solo los bloqueos temporales que él mismo creó cuando vencen; OpenMU no cambia nada si la cuenta ya no está en TemporarilyBanned. `castle_siege_get` es de solo lectura y alimenta la página Castle Siege. Sin ellos, los bloqueos se levantan al abrir Studio con una sesión Administrator y Castle Siege muestra un aviso.

## Preparar Studio

1. En la carpeta de Studio ejecuta `powershell -ExecutionPolicy Bypass -File tools/setup-local.ps1`. Pide el usuario Administrator de OpenMU, su contraseña y la clave Operator sin mostrarlos, y crea `state/local.json` en UTF-8 sin BOM junto con `state` y `logs`. Si tu OpenMU no escucha en 8090, añade `-OpenMuPort <puerto>`. Con `-ServerName "<nombre>"` Studio muestra el nombre de tu servidor en la barra lateral y en la pestaña; también puedes cambiar `ServerName` en `state/local.json`. Nunca sobrescribe un `state/local.json` existente. También puedes copiar [local.example.json](../examples/local.example.json) a mano.
2. Desde la raíz de Studio ejecuta `bun run console/server.ts`. Abre [Studio](http://127.0.0.1:8091/studio/) y entra con tu usuario y contraseña Administrator de OpenMU: Studio los comprueba con OpenMU y abre las dos sesiones a la vez; la contraseña que escribes en ese formulario no se guarda. Si tu usuario tiene doble factor, Studio pide a continuación el código de tu app de autenticación (o un código de recuperación). El usuario de `state/local.json` es el acceso local de emergencia para cuando OpenMU está caído. **Ese archivo sí guarda en texto plano la contraseña del Administrator de OpenMU** (`AdminPassword`, escrita por `setup-local.ps1`): protégelo como una contraseña y no lo compartas. Si cambias esa contraseña en OpenMU o en Administradores, actualiza `AdminPassword` y reinicia Studio; Studio no reescribe el archivo. Mientras tenga la contraseña anterior, el acceso local sigue abriendo Studio, pero tras un rechazo de OpenMU deja de probarla (15 minutos tras el primero y hasta reiniciar tras el segundo) para no bloquear tu usuario, y lo avisa al entrar. Si alguna vez falta la sesión de OpenMU, aparece en la esquina un botón pequeño «OpenMU sin conectar» que abre el formulario sin salir de Studio. Las sesiones sobreviven a un reinicio de Studio durante 8 horas (en `state/studio-sessions.json` solo se guarda un hash de cada una). Para cerrar todas las sesiones, cambia el acceso local o borra ese archivo y reinicia Studio. Cada sesión de Studio queda ligada al usuario Administrator de OpenMU que la abrió: Studio pregunta a OpenMU antes de cada cambio y al menos una vez por minuto al consultar, y la cierra si ese usuario se borró, perdió el rol Administrator, cambió de contraseña o de doble factor. Los cambios hechos desde Administradores cierran además al instante las sesiones de Studio de ese usuario.
3. Ejecuta `bun test ./console` en la carpeta Studio. Comprueba Cuentas, Configuración del mundo y Operación en el navegador. La consulta del catálogo debe listar los Items y mapas de Season 6. **Herramientas de OpenMU** abre Setup y las demás utilidades poco frecuentes en el panel original.
4. Opcional, para encender OpenMU desde Studio cuando está apagado: añade a `state/local.json` `"openMuStart": {"script": "C:\\ruta\\start-openmu.ps1"}` con la ruta absoluta de tu script de arranque y reinicia Studio. El script debe negarse a arrancar si OpenMU ya está en marcha. Studio también lo comprueba: si responde el puerto del panel (8090) o los puertos del juego (44405 y 45901 por defecto; cámbialos con `"ports": [...]`), no lo ejecuta. Con `"openMuStop": {"script": "..."}` aparecen también Apagar y Reiniciar, solo con la sesión de OpenMU abierta y con 0 jugadores conectados.

Registros del servidor, Plugins y contenido, y Administradores (con API keys) ya están en el menú de Studio. Studio abre la página de OpenMU solo para el doble factor y para las tareas poco frecuentes que se listan en Inicio.

El ensayo de arranque extrajo Studio desde Git y usó una base creada desde cero por el inicializador de OpenMU. Generó datos y accesos de prueba en su propio directorio y usó puertos de loopback separados de la partida. Comprobó el catálogo, la sesión Administrator y Setup. Los clientes del juego y los recursos de distribución tienen su propio paso de instalación y verificación.

## Consejos y problemas conocidos en Windows

- **Usa una ruta corta**, por ejemplo `C:\src\mu-studio` y `C:\src\openmu`. En carpetas muy profundas Git y el compilador pierden archivos de OpenMU sin avisar.
- **Bun no tiene que estar en el PATH.** Puedes llamar al ejecutable por su ruta completa, por ejemplo `C:\ruta\a\bun.exe run console/server.ts`.
- **PowerShell 5.1 sirve para arrancar.** Si no tienes PowerShell 7, pon en `state/local.json` la ruta `C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe`.
- **Guarda `state/local.json` en UTF-8 sin BOM.** Con BOM, Bun no puede leerlo y Studio no arranca. PowerShell 5.1 añade BOM con `Set-Content` y `Out-File`, así que edita el archivo en un editor de texto o escribe los bytes con `[IO.File]::WriteAllText($ruta, $texto)`.
- **Base de datos.** Una base nueva se crea con `initdb -D <carpeta> -U postgres -A scram-sha-256 --pwfile <archivo>` y se inicia con `pg_ctl -D <carpeta> -o "-p <puerto> -h 127.0.0.1" start`. Si usas un puerto distinto de 5432, cámbialo en el `ConnectionSettings.xml` de la carpeta publicada de OpenMU (junto a `MUnique.OpenMU.Startup.dll`) y en Studio añade `"ServicePorts": {"database": <puerto>}` a `state/local.json`, para que Operación la muestre en ejecución.
- **Al volver a publicar OpenMU** se copia de nuevo el `ConnectionSettings.xml` de las fuentes. Guarda una copia del tuyo antes y restáuralo después.
- **Otro puerto para OpenMU.** Studio busca OpenMU en `127.0.0.1` y en el puerto `ServicePorts.game` de `state/local.json` (8090 si falta). Studio debe seguir en 8091, porque los cambios del parche solo aceptan peticiones con ese origen.
- **Un solo OpenMU a la vez.** Una copia de prueba usa los mismos puertos que la partida (44405, 44406, 45901, 45902, 45980 y 8090). Detén una antes de iniciar la otra.
- **Iconos e ilustraciones.** El repositorio no incluye arte del cliente. Copia los iconos y mapas de tu instalación como indica [Recursos del panel](resources.md). Las ilustraciones propias van en `Studio/local-art/` con su `local-art.css`, que Git ignora.
- **Reglas del juego** y el acceso con una sola contraseña necesitan OpenMU compilado con el parche de esta entrega. Con un OpenMU anterior, Studio sigue funcionando y vuelve a pedir la página de OpenMU.
