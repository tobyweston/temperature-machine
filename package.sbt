enablePlugins(JavaServerAppPackaging, DebianPlugin, JDebPackaging, SystemdPlugin)

maintainer := "Toby Weston <toby@temperature-machine.com>"

packageSummary := "temperature data logger based on the DS18B20 sensor"

packageDescription := """Homebrew temperature data logger based on the DS18B20 sensor."""

Debian / debianPackageDependencies := Seq("java11-runtime-headless")


// don't package JavaDoc or source
Compile / packageDoc / mappings := Seq()
Compile / packageSrc / mappings := Seq()

// todo add a mapping from /var/log/temperature-machine/xxx.log to symlink /home/pi/.temperature/temperature-machine.log

Linux / daemonUser := "pi"

linuxPackageMappings := {
  val mappings = linuxPackageMappings.value
  mappings map { mapping =>
    val filtered = mapping.mappings filter {
      case (file, _) => !(file.getName == "temperature-machine.1.md")
      case _         => true
    }
    mapping.copy(mappings = filtered)
  } filter {
    _.mappings.nonEmpty
  }
}

// add some custom stuff to the startup scripts (explains why getIpAddress isn't required in application.ini)
bashScriptExtraDefines ++= IO.readLines(sourceDirectory.value / "universal" / "conf" / "find_ip.sh")
bashScriptExtraDefines += """addJava "-Djava.rmi.server.hostname=$(getIpAddress)""""
