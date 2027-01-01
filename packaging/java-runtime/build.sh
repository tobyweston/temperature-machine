#!/usr/bin/env bash
#
# Builds temperature-machine-jre: a cut-down Java 11 (Azul Zulu) for every Raspberry Pi. There's one package for each kind
# of Raspberry Pi OS, and `apt` picks the right one:
#
#   armhf  32-bit, including the original Pi Zero and Pi 1. They're ARMv6, which the OpenJDK packages in Raspberry Pi OS
#          Trixie don't suit
#   arm64  64-bit (Pi 3, Zero 2 and newer)
#
# It's private to temperature-machine: it doesn't provide `java` to the rest of the system.
#
# Usage: packaging/java-runtime/build.sh [armhf] [arm64]
#
# Builds both unless you name one. Needs Docker, writes the .deb files to target/
#
# For a new Java release, change the settings below. The checksums are on https://www.azul.com/downloads

set -euo pipefail

ZULU=zulu11.92.201-ca-jdk11.0.33.1
JAVA_VERSION=11.0.33.1
PACKAGE_REVISION=2

SHA_aarch32hf=6fd8b18f22825f32d7d8545b9a553cf192010ae89fac7f3398635be48c3299ee
SHA_aarch64=b348c48a53d9f96f0968a20d8c4d65a29a23c36c16461622aa3e18f6db8df772
# only used to run the build on an Intel or AMD machine
SHA_x64=9394707fa2ede9929cee172bc0ac5b7cfe9f6af35e5768bf974515a3faa39c67

# `jdeps` finds the first two lines. The rest are only used at run time, so it misses them:
#   jdk.management.agent  the JMX settings in application.ini
#   jdk.localedata        date formats other than American ones
#   jdk.crypto.ec         most HTTPS sites
#   jdk.zipfs             reading files from inside jars
MODULES=java.base,java.compiler,java.desktop,java.management,java.naming,java.rmi,java.scripting,java.sql
MODULES+=,jdk.unsupported
MODULES+=,jdk.management.agent,jdk.localedata,jdk.crypto.ec,jdk.zipfs

INSTALL_FOLDER=/usr/lib/temperature-machine-jre

if [ "${1:-}" != "--in-container" ]; then
  for arch in "$@"; do
    case $arch in
      armhf|arm64) ;;
      *) echo >&2 "Unknown architecture '$arch', use armhf or arm64"; exit 1 ;;
    esac
  done
  root=$(cd "$(dirname "$0")/../.." && pwd)
  mkdir -p "$root/target"
  exec docker run --rm -v "$root/packaging/java-runtime:/packaging:ro" -v "$root/target:/target" \
    debian:trixie-slim bash /packaging/build.sh --in-container "$@"
fi
shift
[ $# -gt 0 ] || set -- armhf arm64

apt-get update -qq
apt-get install -y -qq --no-install-recommends curl ca-certificates binutils >/dev/null

# downloads a JDK to /jdk/<Azul's name for the architecture>, unless it's already there
download() {
  local arch=$1 sha_setting=SHA_$1
  local file=$ZULU-linux_$arch.tar.gz
  [ ! -d "/jdk/$arch" ] || return 0
  echo "Downloading $file..."
  curl -fsSL "https://cdn.azul.com/zulu/bin/$file" -o "/tmp/$file"
  echo "${!sha_setting}  /tmp/$file" | sha256sum --check --quiet
  mkdir -p "/jdk/$arch"
  tar xzf "/tmp/$file" -C "/jdk/$arch" --strip-components 1
}

build() {
  local arch=$1 zulu_arch=$2
  local package=/package/$arch
  local jre=$package$INSTALL_FOLDER
  download "$zulu_arch"
  mkdir -p "$package/DEBIAN" "$(dirname "$jre")"

  echo "Creating the $arch runtime..."
  "/jdk/$build_arch/bin/jlink" --module-path "/jdk/$zulu_arch/jmods" --add-modules "$MODULES" \
    --strip-debug --no-header-files --no-man-pages --output "$jre"

  # Java won't draw charts without some font settings, and usually gets them from the system's fontconfig package. Old
  # versions of Raspberry Pi OS can't download that any more, so supply our own. The chart library brings its own fonts
  printf 'version=1\nsequence.allfonts=default\n' > "$jre/lib/fontconfig.properties"

  # jlink leaves the licences in legal/. Java's licence (GPL 2 with the Classpath Exception) needs them kept
  local doc=$package/usr/share/doc/temperature-machine-jre
  mkdir -p "$doc"
  cat > "$doc/copyright" <<END
This is Azul Zulu $JAVA_VERSION ($ZULU), a build of OpenJDK, with the modules
temperature-machine doesn't use left out. It is not made or supported by Azul.

Downloaded from https://cdn.azul.com/zulu/bin/$ZULU-linux_$zulu_arch.tar.gz
Source code: https://github.com/openjdk/jdk11u

Licence: GNU General Public License version 2, with the Classpath Exception.
The full text, and the licences of the other software it includes, are in
$INSTALL_FOLDER/legal
END

  cat > "$package/DEBIAN/control" <<END
Package: temperature-machine-jre
Version: $JAVA_VERSION-$PACKAGE_REVISION
Architecture: $arch
Section: java
Priority: optional
Maintainer: Toby Weston
Installed-Size: $(du -sk "$package" | cut -f1)
Depends: libc6, zlib1g
Description: Java 11 runtime for temperature-machine
 A cut-down Java runtime that runs on every Raspberry Pi, including the
 original Raspberry Pi Zero. It's only for temperature-machine and doesn't
 add a java command.
END

  chmod -R u=rwX,go=rX "$package"
  dpkg-deb --root-owner-group -Zxz --build "$package" /target
}

# jlink has to run on this machine, and be the same version as the modules it's given
case $(uname -m) in
  aarch64) build_arch=aarch64 ;;
  x86_64)  build_arch=x64 ;;
  *)       echo >&2 "Can't build on $(uname -m)"; exit 1 ;;
esac
download "$build_arch"

for arch in "$@"; do
  case $arch in
    armhf) build armhf aarch32hf ;;
    arm64) build arm64 aarch64 ;;
  esac
done
