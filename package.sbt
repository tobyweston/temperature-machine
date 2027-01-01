enablePlugins(JavaServerAppPackaging, DebianPlugin, JDebPackaging, SystemdPlugin)

maintainer := "Toby Weston"

packageSummary := "temperature data logger based on the DS18B20 sensor"

packageDescription := """Homebrew temperature data logger based on the DS18B20 sensor."""

// We supply our own Java because Raspberry Pi OS Trixie's doesn't suit the ARMv6 Pi Zero: 21 crashes, 25 is interpreted.
// See packaging/java-runtime. That's built for 32-bit and 64-bit; this package suits both, as it has no native code
Debian / debianPackageDependencies := Seq("temperature-machine-jre (>= 11)")


// don't package JavaDoc or source
Compile / packageDoc / mappings := Seq()
Compile / packageSrc / mappings := Seq()

// todo add a mapping from /var/log/temperature-machine/xxx.log to symlink /home/pi/.temperature/temperature-machine.log

Linux / daemonUser := "pi"

// Java exits with this when it's asked to stop. Without it, systemd says the service failed after a normal stop
Debian / systemdSuccessExitStatus += "143"

// The generated script for `apt purge` deletes the daemon user, which could be someone's own login. It does nothing else,
// so leave it out
Debian / maintainerScripts := (Debian / maintainerScripts).value - "postrm"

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

// use our own Java when it's installed, whatever other versions the Pi has. Without it (`sbt stage` on a Mac, say), the
// script falls back to JAVA_HOME or the java on the path
bashScriptExtraDefines += "[ -x /usr/lib/temperature-machine-jre/bin/java ] && bundled_jvm=/usr/lib/temperature-machine-jre"

// The service runs as the daemon user (pi), so the command has to as well, whoever is logged in. Otherwise `--init` saves
// the config in their own home folder, where the service doesn't look. Only applies to the installed package
bashScriptExtraDefines += s"service_user=${(Linux / daemonUser).value}"
bashScriptExtraDefines += s"installed_script=${defaultLinuxInstallLocation.value}/${(Linux / packageName).value}/bin/${executableScriptName.value}"
bashScriptExtraDefines += """
switchToServiceUser() {
  [ "$real_script_path" = "$installed_script" ] || return 0
  [ "$(id -un)" = "$service_user" ] && return 0
  case "$1" in -h|-help|--help|--version) return 0 ;; esac

  # the service user might not be allowed in the current folder
  cd /
  if [ "$(id -u)" = 0 ]; then
    exec runuser -u "$service_user" -- "$installed_script" "$@"
  fi
  command -v sudo > /dev/null || die "Run this as the '$service_user' user, or as root"
  exec sudo -H -u "$service_user" -- "$installed_script" "$@"
}
switchToServiceUser "$@"
"""
