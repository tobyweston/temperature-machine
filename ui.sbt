import scala.sys.process._

// The web UI in ui/ has its own build, which needs Node. It only runs when packaging, so compiling, testing and
// running the backend don't need Node (or include the UI: see ui/README.md for running the two together).

val buildUi = taskKey[Seq[(File, String)]]("Build the web UI and list its files, for adding to the jar")

buildUi := {
  val ui = baseDirectory.value / "ui"
  val log = streams.value.log

  def npm(args: String*): Unit = {
    log.info(s"ui: npm ${args.mkString(" ")}")
    val exit = Process("npm" +: args, ui).!
    if (exit != 0) sys.error(s"'npm ${args.mkString(" ")}' failed in $ui")
  }

  // npm writes this file when it installs, so it's older than package-lock.json if the dependencies have changed
  val installed = ui / "node_modules" / ".package-lock.json"
  if (!installed.exists || installed.lastModified < (ui / "package-lock.json").lastModified) npm("ci")
  npm("run", "build")

  val build = ui / "build"
  if (!(build / "index.html").exists) sys.error(s"The web UI wasn't built: there's no index.html in $build")
  Path.allSubpaths(build).filter(_._1.isFile).toSeq
}

Compile / packageBin / mappings ++= buildUi.value

// build the single jar from our packaged jar (which has the UI), not from the compiled classes
assembly / fullClasspath := (Runtime / fullClasspathAsJars).value
