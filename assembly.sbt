assembly / assemblyJarName := s"${name.value}-${version.value}.jar"

assembly / assemblyMergeStrategy := {
  case PathList(xs @ _*) if xs.last == "module-info.class" => MergeStrategy.discard
  // log4j needs its plugin descriptors merged to work from a single jar
  case PathList("META-INF", "org", "apache", "logging", xs @ _*) => MergeStrategy.first
  case x =>
    val oldStrategy = (assembly / assemblyMergeStrategy).value
    oldStrategy(x)
}

Compile / doc / sources := Seq.empty
Compile / packageDoc / publishArtifact := false
