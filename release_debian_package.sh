#!/usr/bin/env bash
#
# Releases temperature-machine: builds the packages, signs them, tags the release and publishes to robotooling.com.
#
# Usage: ./release_debian_package.sh <tag, i.e. v2.3>
#
# It releases what's on GitHub's master branch, from a fresh clone in target/release, so uncommitted or unpushed work in
# this folder isn't included or touched. Nothing is pushed until you confirm. If it fails before then, just run it again.
#
# Prerequisites: `brew install aptly gnupg`, sbt, node, Docker, and the private signing key (gpg asks for its passphrase)
#
# To try it out without publishing, point these somewhere else:
#   ORIGIN        this project's git repository
#   ROBOTOOLING   the git repository behind robotooling.com
#   SITE          where that's published
#   SIGNING_KEY   the key to sign with

set -euo pipefail
cd "$(dirname "$0")"

ROOT=$(pwd)
ORIGIN=${ORIGIN:-$(git remote get-url origin)}
ROBOTOOLING=${ROBOTOOLING:-git@github.com:tobyweston/robotooling.git}
SITE=${SITE:-https://robotooling.com}
# people have added this key to their machines, so changing it means they all have to add the new one
SIGNING_KEY=${SIGNING_KEY:-39E273602C8E7CE30DDDC32700258F48226612AE}

ARCHITECTURES="armhf arm64"
APTLY_REPO=badrobot-releases
WORK=$ROOT/target/release
MAN=src/linux/usr/share/man/man1/temperature-machine.1

say() { echo; echo "$*"; }
die() { echo >&2; echo >&2 "$*"; exit 1; }
aptly_() { aptly -config=debian/.aptly.conf "$@"; }
in_repo() { aptly_ repo search "$APTLY_REPO" "$1" > /dev/null 2>&1; }

if [ $# -ne 1 ] || [[ $1 != v* ]]; then
  die "Usage: $0 <tag, i.e. v2.3>"
fi
TAG=$1
VERSION=${TAG#v}

for tool in git sbt npm aptly gpg curl; do
  command -v $tool > /dev/null || die "Can't find '$tool', see the prerequisites at the top of $0"
done
gpg --list-secret-keys "$SIGNING_KEY" > /dev/null 2>&1 || die "The private signing key $SIGNING_KEY isn't in your gpg keyring"

say "Checking the signing key's passphrase..."
GPG_TTY=$(tty) || GPG_TTY=
export GPG_TTY
echo test | gpg --local-user "$SIGNING_KEY" --clearsign > /dev/null || die "Can't sign with $SIGNING_KEY"

say "Getting the latest code from $ORIGIN..."
rm -rf "$WORK"
mkdir -p "$WORK"
git clone --quiet --branch master --reference "$ROOT" --dissociate "$ORIGIN" "$WORK/temperature-machine"
git clone --quiet --branch gh-pages "$ROBOTOOLING" "$WORK/robotooling"
for clone in temperature-machine robotooling; do
  git -C "$WORK/$clone" config user.name "$(git config user.name)"
  git -C "$WORK/$clone" config user.email "$(git config user.email)"
done
cd "$WORK/temperature-machine"

# pre-conditions
grep -qF "version := \"$VERSION\"" version.sbt || die "version.sbt on master doesn't say $VERSION: $(grep 'version :=' version.sbt)"
[ -z "$(git tag --list "$TAG")" ] || die "$TAG has already been released"
in_repo "temperature-machine (= $VERSION)" && die "$VERSION is already in the package repository"
[ -x packaging/java-runtime/build.sh ] || die "packaging/java-runtime/build.sh isn't on master. The package needs the Java it builds"
if [ "$(git log -1 --format=%ct -- $MAN.md)" -gt "$(git log -1 --format=%ct -- $MAN)" ]; then
  die "The man page is older than $MAN.md. Update it with 'ronn --roff $MAN.md' and commit it"
fi

say "Testing and building $VERSION..."
sbt clean test Debian/packageBin
PACKAGES=$(ls target/temperature-machine_"$VERSION"_*.deb)

# only add a Java package when it's new. People may already have installed the current one, so it mustn't change
jre_setting() { sed -n "s/^$1=//p" packaging/java-runtime/build.sh; }
JRE_VERSION=$(jre_setting JAVA_VERSION)-$(jre_setting PACKAGE_REVISION)
for arch in $ARCHITECTURES; do
  if in_repo "temperature-machine-jre (= $JRE_VERSION), \$Architecture (= $arch)"; then
    say "Java $JRE_VERSION for $arch is already in the package repository"
  else
    say "Building Java $JRE_VERSION for $arch..."
    packaging/java-runtime/build.sh "$arch"
    PACKAGES="$PACKAGES target/temperature-machine-jre_${JRE_VERSION}_$arch.deb"
  fi
done

say "Adding to the package repository..."
# shellcheck disable=SC2086 # it's a list, and the names don't have spaces
aptly_ repo add "$APTLY_REPO" $PACKAGES

# `aptly publish update` ignores new architectures without saying so, so start again each time
aptly_ publish drop stable
aptly_ -distribution=stable -architectures="${ARCHITECTURES// /,}" publish repo -gpg-key="$SIGNING_KEY" \
  -component=temperature-machine "$APTLY_REPO"

# check that every architecture has both packages before going any further
PUBLISHED=debian/aptly/public
for arch in $ARCHITECTURES; do
  list=$PUBLISHED/dists/stable/temperature-machine/binary-$arch/Packages
  for file in "/temperature-machine_${VERSION}_" "/temperature-machine-jre_${JRE_VERSION}_$arch.deb"; do
    grep -q "^Filename: .*$file" "$list" || die "$file is missing from $list"
  done
done
gpg --verify "$PUBLISHED/dists/stable/InRelease" > /dev/null 2>&1 || die "The package list isn't signed properly"

git add debian/aptly
git commit --quiet -m "Add $VERSION to the package repository"
git tag -a "$TAG" -m "releasing $TAG"

rm -rf "$WORK/robotooling/debian"
cp -R "$PUBLISHED" "$WORK/robotooling/debian"

say "Ready to release $TAG:"
for file in $PACKAGES; do echo "  $(du -h "$file" | cut -f1) $(basename "$file")"; done
echo "This pushes the tag to $ORIGIN"
echo "and publishes to $SITE, where people will be offered it straight away."
answer=
read -r -p "Type '$TAG' to go ahead: " answer || true
[ "$answer" = "$TAG" ] || die "Not released. Nothing has been pushed"

git push --quiet --atomic origin master "$TAG"

# this also updates the copies that older installs read, see the README there
say "Publishing to $SITE..."
"$WORK/robotooling/update.sh" ||
  die "$TAG is tagged, but NOT published. Fix the problem, then run $WORK/robotooling/update.sh"

say "Waiting for it to appear on $SITE..."
waiting_for="$SITE/debian/dists/stable/temperature-machine/binary-armhf/Packages $SITE/debian/Packages"
for _ in $(seq 1 60); do
  missing=
  for url in $waiting_for; do
    curl -fsL "$url" 2> /dev/null | grep "^Filename: .*/temperature-machine_${VERSION}_" > /dev/null || missing="$missing $url"
  done
  [ -n "$missing" ] || break
  sleep 5
done
[ -z "$missing" ] || die "$TAG is pushed, but after 5 minutes it's not at:$missing"

say "Released $TAG. Run 'git pull' to get the updated package repository."
