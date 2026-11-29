# Datos privados y vista de balance

Studio puede mostrar las mediciones de siete personajes QA designados por quien administra la instalación. Para habilitar esa vista, añade el objeto `BalanceFixtureCharacters` a tu archivo privado `state/local.json` y asigna un personaje de prueba distinto a cada clase. Usa nombres de 3 a 10 letras o dígitos. Este ejemplo usa personajes ficticios.

```json
{
  "BalanceFixtureCharacters": {
    "Dark Wizard": "TrialMage",
    "Dark Knight": "TrialBlade",
    "Fairy Elf": "TrialElf",
    "Magic Gladiator": "TrialMagic",
    "Dark Lord": "TrialLord",
    "Summoner": "TrialWitch",
    "Rage Fighter": "TrialFist"
  }
}
```

Reinicia Studio después de cambiar su configuración. Con los siete nombres válidos, la vista comprueba que las clases, los personajes y las mediciones coincidan con los informes locales de preparación o de entrada y persistencia. Usa los nombres exactos de los personajes, incluidas las mayúsculas. Si falta la configuración o es inválida, la vista muestra la medición como no disponible y omite la lectura de los informes.

Conserva el archivo de configuración y los informes en el directorio privado de tu instalación. Los laboratorios de Harmony y Sockets usan ejemplos sintéticos independientes del servidor.
