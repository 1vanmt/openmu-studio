# Contributing

[Versión en español abajo](#versión-en-español)

Thanks for helping make Studio better for OpenMU admins.

- **Bugs and ideas:** open an issue with the templates. Never include passwords, `state/local.json`, database copies or unredacted logs. Security problems go privately, as [SECURITY.md](SECURITY.md) explains.
- **Pull requests:** keep each change focused. Run `bun test ./console` from the `Studio` folder and make sure it passes. If you change the OpenMU patch, also run the affected OpenMU tests.
- **Safety model:** every change in Studio is reviewed, then confirmed, then recorded in the Audit. New editors must follow the same flow and must not raise limits or permissions to make something work.
- **Both languages:** every text in the interface has an English and a Spanish version. Keep the usual MU names in English (Inventory, Equipment, Excellent, Ancient, Wings, Vault…).
- **No game art:** do not commit client files, Item icons or maps. They belong to Webzen; each installation adds its own (see [resources](Studio/docs/resources.md)).

By contributing you agree that your work is released under the [MIT license](LICENSE).

---

## Versión en español

Gracias por ayudar a mejorar Studio para los administradores de OpenMU.

- **Fallos e ideas:** abre una incidencia con las plantillas. No incluyas contraseñas, `state/local.json`, copias de la base de datos ni registros sin ocultar. Los problemas de seguridad se avisan en privado, como indica [SECURITY.md](SECURITY.md#versión-en-español).
- **Pull requests:** que cada cambio sea concreto. Ejecuta `bun test ./console` desde la carpeta `Studio` y comprueba que pasa. Si cambias el parche de OpenMU, ejecuta también las pruebas de OpenMU afectadas.
- **Modelo de seguridad:** cada cambio en Studio se revisa, se confirma y queda en la Auditoría. Los editores nuevos deben seguir ese flujo y no subir límites ni permisos para que algo funcione.
- **Dos idiomas:** cada texto de la interfaz tiene versión en inglés y en español. Conserva los nombres habituales de MU en inglés (Inventory, Equipment, Excellent, Ancient, Wings, Vault…).
- **Sin arte del juego:** no subas archivos del cliente, iconos de Items ni mapas. Son de Webzen; cada instalación añade los suyos (ver [recursos](Studio/docs/resources.md#versión-en-español)).

Al contribuir aceptas que tu trabajo se publique con la [licencia MIT](LICENSE).
