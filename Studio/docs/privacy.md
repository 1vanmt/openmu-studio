# Datos privados

Studio guarda su configuración y los accesos en `state/local.json`, un archivo privado de tu instalación que no se incluye en la entrega. Conserva ese archivo y los informes que genera Studio en el directorio privado de tu instalación.

Las pruebas usan solo datos ficticios (cuentas, contraseñas y personajes de ejemplo), nunca datos de un servidor real.

## Seguridad

Studio y las herramientas que el parche añade a OpenMU sirven para administrar el servidor: quien llegue a ellas puede cambiar cuentas, Items y reglas del juego. Por eso:

- Studio escucha solo en `127.0.0.1:8091` y rechaza peticiones de otra dirección. No lo publiques en internet ni en tu red con un proxy o una redirección de puertos.
- Arranca OpenMU con `ASPNETCORE_URLS=http://127.0.0.1:8090` y `OPENMU_LISTEN_LOOPBACK_ONLY=1`, como indica el [arranque local](local-setup.md). Sin esas variables, el panel de OpenMU puede quedar abierto en todas las interfaces.
- Los puertos del juego (Connect Server y Game Servers) son los únicos que tus jugadores necesitan.
- Usa contraseñas propias y largas para OpenMU y PostgreSQL. Las de los ejemplos y las pruebas son ficticias y no deben usarse.
- No subas `state/local.json`, copias de la base de datos ni registros del servidor a ningún repositorio.

Si encuentras un problema de seguridad, avísalo en privado al autor del repositorio en lugar de abrir una incidencia pública.

## Security (English)

Studio and the tools the patch adds to OpenMU administer the server. Keep Studio on `127.0.0.1:8091` and OpenMU's panel on `127.0.0.1:8090` (`ASPNETCORE_URLS` and `OPENMU_LISTEN_LOOPBACK_ONLY=1`); never expose them through a proxy or port forwarding. Only the game ports need to be reachable by players. Use your own strong passwords; the ones in examples and tests are fake. Never commit `state/local.json`, database copies or server logs. Report security problems privately to the repository owner.
