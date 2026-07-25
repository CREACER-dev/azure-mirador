' Arranca el servidor de Azure Mirador SIN ventana de consola.
' Lo llama INICIAR.bat; no hace falta ejecutarlo a mano.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh  = CreateObject("WScript.Shell")

carpeta = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = carpeta

' El 0 final = ventana oculta. El False = no esperar a que termine.
sh.Run "cmd /c node ""server\src\index.js"" >> ""mirador.log"" 2>&1", 0, False
