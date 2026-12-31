# Part of the launcher script (see start-up.sbt). Makes the service start in about 60% of the time on a Pi Zero, by saving
# the work Java does to load our classes.
#
# The first start after an install or upgrade is a normal one, which lists the classes it uses. A few minutes later, a
# low priority job turns the list into an archive (about 50MB, and 5 minutes' work on a Pi Zero). Later starts use that.
#
# Java checks that the archive matches the libraries and itself, and carries on without it if not. It's only a cache, so
# it's safe to delete.

# in kB
memory() { awk -v name="$1:" '$1 == name { print $2 }' /proc/meminfo; }

useClassArchive() {
  # only for the installed service: not on development machines, or for commands like --version
  [ -n "$bundled_jvm" ] && [ "$real_script_path" = "$installed_script" ] && [ $# -eq 0 ] || return 0

  # making the archive takes about 160MB for a few minutes, which is too much for the first Pis, with 256MB in all
  [ "$(memory MemTotal)" -gt 400000 ] || return 0

  local cache="$HOME/.cache/temperature-machine"
  local java="$bundled_jvm/bin/java"
  # changes whenever the app or Java does
  local id=$(ls -lL --time-style=+%s "$lib_dir" "$bundled_jvm/release" "$bundled_jvm/lib/modules" | cksum | cut -d' ' -f1)
  local archive="$cache/$id.jsa"
  local classes="$cache/$id.classes"

  if [ -f "$archive" ]; then
    addJava "-Xshare:auto"
    addJava "-XX:SharedArchiveFile=$archive"
    return 0
  fi

  mkdir -p "$cache" 2> /dev/null && [ -w "$cache" ] || return 0
  rm -f "$cache"/*.jsa "$cache"/*.classes "$cache"/*.tmp
  [ "$(df -Pk "$cache" | awk 'NR == 2 { print $4 }')" -gt 200000 ] || return 0

  addJava "-Xshare:off"
  addJava "-XX:DumpLoadedClassList=$classes"
  (
    sleep "${CLASS_ARCHIVE_DELAY:-300}"
    # this script turns into the app, so has the same process id. Don't bother if it's gone
    kill -0 $$ 2> /dev/null || exit 0
    # leave it for another time if something else needs the memory
    if [ "$(memory MemAvailable)" -lt 190000 ]; then rm -f "$classes"; exit 0; fi
    # the app is still adding to the list, so the last line might be incomplete
    sed '$d' "$classes" > "$classes.tmp"
    nice -n 19 "$java" -Xshare:dump -Xmx128m -XX:+UseSerialGC -XX:SharedClassListFile="$classes.tmp" \
      -XX:SharedArchiveFile="$archive.tmp" -cp "$app_classpath" && mv "$archive.tmp" "$archive"
    rm -f "$classes" "$classes.tmp" "$archive.tmp"
  ) > /dev/null 2>&1 < /dev/null &
}
useClassArchive "$@"
