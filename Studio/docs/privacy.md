# Private data and security

[Versión en español abajo](#versión-en-español)

Studio keeps its configuration and access details in `state/local.json`, a private file of your installation that is not part of the release. Keep that file and the reports Studio generates in your installation's private folder.

Tests use only fake data (example accounts, passwords and characters), never data from a real server.

## Security

Studio and the tools the patch adds to OpenMU administer the server: whoever reaches them can change accounts, Items and game rules. So:

- Studio listens only on `127.0.0.1:8091` and refuses requests from any other address. Do not publish it to the internet or your network through a proxy or port forwarding.
- Start OpenMU with `ASPNETCORE_URLS=http://127.0.0.1:8090` and `OPENMU_LISTEN_LOOPBACK_ONLY=1`, as the [local setup](local-setup.en.md) explains. Without those variables, the OpenMU panel may listen on every interface.
- The game ports (Connect Server and Game Servers) are the only ones your players need.
- Use your own long passwords for OpenMU and PostgreSQL. The ones in examples and tests are fake and must not be used.
- Never commit `state/local.json`, database copies or server logs to any repository.

If you find a security problem, report it privately to the repository owner instead of opening a public issue.

---

## Versión en español

Studio guarda su configuración y los accesos en `state/local.json`, un archivo privado de tu instalación que no se incluye en la entrega. Conserva ese archivo y los informes que genera Studio en el directorio privado de tu instalación.

Las pruebas usan solo datos ficticios (cuentas, contraseñas y personajes de ejemplo), nunca datos de un servidor real.

### Seguridad

Studio y las herramientas que el parche añade a OpenMU sirven para administrar el servidor: quien llegue a ellas puede cambiar cuentas, Items y reglas del juego. Por eso:

- Studio escucha solo en `127.0.0.1:8091` y rechaza peticiones de otra dirección. No lo publiques en internet ni en tu red con un proxy o una redirección de puertos.
- Arranca OpenMU con `ASPNETCORE_URLS=http://127.0.0.1:8090` y `OPENMU_LISTEN_LOOPBACK_ONLY=1`, como indica el [arranque local](local-setup.md). Sin esas variables, el panel de OpenMU puede quedar abierto en todas las interfaces.
- Los puertos del juego (Connect Server y Game Servers) son los únicos que tus jugadores necesitan.
- Usa contraseñas propias y largas para OpenMU y PostgreSQL. Las de los ejemplos y las pruebas son ficticias y no deben usarse.
- No subas `state/local.json`, copias de la base de datos ni registros del servidor a ningún repositorio.

Si encuentras un problema de seguridad, avísalo en privado al autor del repositorio en lugar de abrir una incidencia pública.
