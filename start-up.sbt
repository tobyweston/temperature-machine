// after package.sbt (they're read in alphabetical order), as it uses the Java and the user that sets up
bashScriptExtraDefines ++= IO.readLines(baseDirectory.value / "packaging" / "class-archive.sh")
