// Copied from web/src/complabs/linux/manuals.ts; keep the two in step.
// What `command --help` prints and what `man command` shows, for the
// commands the lab's terminal has. Shortened from the GNU, sudo, apt and
// Flatpak originals to the options a learner meets, keeping their layout
// and words, so reading a real manual page later is familiar.

export const usage: Record<string, string> = {
  ls: `Usage: ls [OPTION]... [FILE]...
List information about the FILEs (the current directory by default).
Sort entries alphabetically.

  -a, --all                  do not ignore entries starting with .
  -A, --almost-all           do not list implied . and ..
  -d, --directory            list directories themselves, not their contents
  -h, --human-readable       with -l, print sizes like 1K 234M 2G etc.
  -l                         use a long listing format
      --help        display this help and exit`,
  mkdir: `Usage: mkdir [OPTION]... DIRECTORY...
Create the DIRECTORY(ies), if they do not already exist.

  -p, --parents     no error if existing, make parent directories as needed
  -v, --verbose     print a message for each created directory
      --help        display this help and exit`,
  rmdir: `Usage: rmdir [OPTION]... DIRECTORY...
Remove the DIRECTORY(ies), if they are empty.

      --help        display this help and exit`,
  touch: `Usage: touch [OPTION]... FILE...
Update the access and modification times of each FILE to the current time.

A FILE argument that does not exist is created empty.

      --help        display this help and exit`,
  cp: `Usage: cp [OPTION]... SOURCE DEST
  or:  cp [OPTION]... SOURCE... DIRECTORY
Copy SOURCE to DEST, or multiple SOURCE(s) to DIRECTORY.

  -i, --interactive            prompt before overwrite
  -R, -r, --recursive          copy directories recursively
      --help        display this help and exit`,
  mv: `Usage: mv [OPTION]... SOURCE DEST
  or:  mv [OPTION]... SOURCE... DIRECTORY
Rename SOURCE to DEST, or move SOURCE(s) to DIRECTORY.

  -i, --interactive            prompt before overwrite
      --help        display this help and exit`,
  rm: `Usage: rm [OPTION]... [FILE]...
Remove (unlink) the FILE(s).

  -f, --force           ignore nonexistent files and arguments, never prompt
  -i                    prompt before every removal
  -r, -R, --recursive   remove directories and their contents recursively
      --help        display this help and exit

By default, rm does not remove directories.  Use the --recursive (-r or -R)
option to remove each listed directory, too, along with all of its contents.

Note that if you use rm to remove a file, it might be possible to recover
some of its contents, given sufficient expertise and/or time.`,
  cat: `Usage: cat [OPTION]... [FILE]...
Concatenate FILE(s) to standard output.

      --help        display this help and exit

Examples:
  cat f - g  Output f's contents, then standard input, then g's contents.`,
  echo: `Usage: echo [SHORT-OPTION]... [STRING]...
Echo the STRING(s) to standard output.

  -n             do not output the trailing newline
      --help     display this help and exit`,
  pwd: `pwd: pwd [-LP]
    Print the name of the current working directory.`,
  whoami: `Usage: whoami [OPTION]...
Print the user name associated with the current effective user ID.

      --help        display this help and exit`,
  chmod: `Usage: chmod [OPTION]... MODE[,MODE]... FILE...
  or:  chmod [OPTION]... OCTAL-MODE FILE...
Change the mode of each FILE to MODE.

      --help        display this help and exit

Each MODE is of the form '[ugoa]*([-+=]([rwxXst]*|[ugo]))+|[-+=][0-7]+'.`,
  uname: `Usage: uname [OPTION]...
Print certain system information.  With no OPTION, same as -s.

  -a, --all                print all information
  -s, --kernel-name        print the kernel name
  -n, --nodename           print the network node hostname
  -r, --kernel-release     print the kernel release
  -v, --kernel-version     print the kernel version
  -m, --machine            print the machine hardware name
  -o, --operating-system   print the operating system
      --help        display this help and exit`,
  sudo: `usage: sudo -h | -K | -k | -V
usage: sudo [-u user] command

Options:
  -h, --help                    display help message and exit
  -k, --reset-timestamp         invalidate timestamp file`,
  apt: `apt 2.7.14 (amd64)
Usage: apt [options] command

apt is a commandline package manager and provides commands for
searching and managing as well as querying information about packages.

Most used commands:
  list - list packages based on package names
  search - search in package descriptions
  show - show package details
  install - install packages
  remove - remove packages
  update - update list of available packages
  upgrade - upgrade the system by installing/upgrading packages`,
  flatpak: `Usage:
  flatpak [OPTION…] COMMAND

Builtin Commands:
 Manage installed applications and runtimes
  install                Install an application or runtime
  update                 Update an installed application or runtime
  uninstall              Uninstall an installed application or runtime
  list                   List installed apps and/or runtimes

 Find applications and runtimes
  search                 Search for remote apps/runtimes

 Running applications
  run                    Run an application`,
  groups: `Usage: groups [OPTION]... [USERNAME]...
Print group memberships for each USERNAME or, if no USERNAME is specified, for
the current process (which may differ if the groups database has changed).

      --help        display this help and exit`,
  passwd: `Usage: passwd [options] [LOGIN]

Options:
  -h, --help                    display this help message and exit`,
  nano: `Usage: nano [OPTIONS] [[+LINE[,COLUMN]] FILE]...

To place the cursor on a specific line of a file, put the line number with
a '+' before the filename.

 -h        --help             Show this help text and exit`,
  history: `history: history [-c] [-d offset] [n]
    Display or manipulate the history list.`,
  clear: `Usage: clear [options]

Options:
  -x       do not try to clear scrollback`,
};

// A manual page: its NAME, SYNOPSIS and DESCRIPTION, as `man` lays them out.
const page = (name: string, sec: number, title: string, synopsis: string, body: string) =>
  `${name.toUpperCase()}(${sec})${' '.repeat(10)}User Commands${' '.repeat(10)}${name.toUpperCase()}(${sec})

NAME
       ${name} - ${title}

SYNOPSIS
       ${synopsis}

DESCRIPTION
${body.split('\n').map((l) => (l ? `       ${l}` : '')).join('\n')}`;

export const manPages: Record<string, string> = {
  ls: page('ls', 1, 'list directory contents', 'ls [OPTION]... [FILE]...', `List information about the FILEs (the current directory by default).
Sort entries alphabetically.

-a, --all
       do not ignore entries starting with .

-A, --almost-all
       do not list implied . and ..

-h, --human-readable
       with -l and -s, print sizes like 1K 234M 2G etc.

-l     use a long listing format`),
  pwd: page('pwd', 1, 'print name of current/working directory', 'pwd [OPTION]...', 'Print the full filename of the current working directory.'),
  mkdir: page('mkdir', 1, 'make directories', 'mkdir [OPTION]... DIRECTORY...', `Create the DIRECTORY(ies), if they do not already exist.

-p, --parents
       no error if existing, make parent directories as needed`),
  rmdir: page('rmdir', 1, 'remove empty directories', 'rmdir [OPTION]... DIRECTORY...', 'Remove the DIRECTORY(ies), if they are empty.'),
  touch: page('touch', 1, 'change file timestamps', 'touch [OPTION]... FILE...', `Update the access and modification times of each FILE to the current time.

A FILE argument that does not exist is created empty.`),
  cp: page('cp', 1, 'copy files and directories', 'cp [OPTION]... SOURCE DEST\n       cp [OPTION]... SOURCE... DIRECTORY', `Copy SOURCE to DEST, or multiple SOURCE(s) to DIRECTORY.

-i, --interactive
       prompt before overwrite

-R, -r, --recursive
       copy directories recursively`),
  mv: page('mv', 1, 'move (rename) files', 'mv [OPTION]... SOURCE DEST\n       mv [OPTION]... SOURCE... DIRECTORY', `Rename SOURCE to DEST, or move SOURCE(s) to DIRECTORY.

-i, --interactive
       prompt before overwrite`),
  rm: page('rm', 1, 'remove files or directories', 'rm [OPTION]... [FILE]...', `This manual page documents the GNU version of rm.  rm removes each
specified file.  By default, it does not remove directories.

If the -I or --interactive=once option is given, and there are more than
three files or the -r, -R, or --recursive are given, then rm prompts the
user for whether to proceed with the entire operation.

-f, --force
       ignore nonexistent files and arguments, never prompt

-i     prompt before every removal

-r, -R, --recursive
       remove directories and their contents recursively

--no-preserve-root
       do not treat '/' specially

Note that if you use rm to remove a file, it might be possible to recover
some of its contents, given sufficient expertise and/or time.`),
  cat: page('cat', 1, 'concatenate files and print on the standard output', 'cat [OPTION]... [FILE]...', 'Concatenate FILE(s) to standard output.'),
  echo: page('echo', 1, 'display a line of text', 'echo [SHORT-OPTION]... [STRING]...', `Echo the STRING(s) to standard output.

-n     do not output the trailing newline`),
  nano: page('nano', 1, 'Nano\'s ANOther text editor, inspired by Pico', 'nano [options] [[+line[,column]] file]...', `nano is a small and friendly editor.

The bottom two lines show the most important commands; the ^ means
the Ctrl key.  ^O writes the file out (saves it), ^X exits; if the
text was changed, nano first asks whether to save it.`),
  man: page('man', 1, 'an interface to the system reference manuals', 'man [man options] [[section] page ...] ...', `man is the system's manual pager.  Each page argument given to man is
normally the name of a program, utility or function.

The table below shows the section numbers of the manual:
1   Executable programs or shell commands
5   File formats and conventions, e.g. /etc/passwd
8   System administration commands (usually only for root)

Press q to quit.`),
  whoami: page('whoami', 1, 'print effective user name', 'whoami [OPTION]...', 'Print the user name associated with the current effective user ID.'),
  groups: page('groups', 1, 'print the groups a user is in', 'groups [OPTION]... [USERNAME]...', 'Print group memberships for each USERNAME or, if no USERNAME is specified, for the current process.'),
  chmod: page('chmod', 1, 'change file mode bits', 'chmod [OPTION]... MODE[,MODE]... FILE...\n       chmod [OPTION]... OCTAL-MODE FILE...', `chmod changes the file mode bits of each given file according to mode.

The letters rwx select file mode bits for the affected users: read (r),
write (w) and execute (x).  The letters ugo say whose: the user who owns
it (u), other users in the file's group (g), other users not in the
file's group (o).  A numeric mode is one to four octal digits: 4 is read,
2 is write and 1 is execute, added together.`),
  uname: page('uname', 1, 'print system information', 'uname [OPTION]...', `Print certain system information.  With no OPTION, same as -s.

-a, --all
       print all information

-r, --kernel-release
       print the kernel release

-o, --operating-system
       print the operating system`),
  sudo: `SUDO(8)               System Manager's Manual               SUDO(8)

NAME
       sudo - execute a command as another user

SYNOPSIS
       sudo [-u user] command

DESCRIPTION
       sudo allows a permitted user to execute a command as the superuser
       or another user, as specified by the security policy.

       When sudo asks for a password, it is the invoking user's own
       password, not the superuser's.  Once given, it is not asked for
       again for a short time (15 minutes on Ubuntu).

       -k, --reset-timestamp
              invalidate the user's cached credentials`,
  apt: `APT(8)                          APT                          APT(8)

NAME
       apt - command-line interface

SYNOPSIS
       apt [-h] [-o=config_string] [-c=config_file] [-t=target_release]
           [-a=architecture] {list | search | show | update |
           install pkg... | remove pkg... | upgrade | full-upgrade}

DESCRIPTION
       apt provides a high-level commandline interface for the package
       management system.

   update (apt-get(8))
       update is used to download package information from all configured
       sources.  Other commands operate on this data to e.g. perform package
       upgrades or search in and display details about all packages.

   upgrade (apt-get(8))
       upgrade is used to install available upgrades of all packages
       currently installed on the system from the sources configured.

   install, reinstall, remove, purge (apt-get(8))
       Performs the requested action on one or more packages specified via
       regex(7), glob(7) or exact match.

   search (apt-cache(8))
       search can be used to search for the given regex(7) term(s) in the
       list of available packages and display matches.`,
  flatpak: page('flatpak', 1, 'Build, install and run applications and runtimes', 'flatpak [OPTION...] {COMMAND}', `Flatpak is a tool for managing applications and the runtimes used to
run them.  In the Flatpak model, applications can be built and distributed
independently from the host system they are used on, and they are
isolated from the host system ('sandboxed') to some degree, at runtime.

Applications are installed from remotes, such as Flathub; a remote is
a repository that Flatpak checks the signatures of.

install    Install an application or runtime from a remote
uninstall  Uninstall an installed application or runtime
list       List installed applications and/or runtimes
search     Search for applications and runtimes
run        Run an application`),
  passwd: page('passwd', 1, 'change user password', 'passwd [options] [LOGIN]', `The passwd command changes passwords for user accounts.  A normal user
may only change the password for their own account, while the superuser
may change the password for any account.

The user is first prompted for their old password, if one is present.
The user is then prompted twice for a replacement password.`),
  tree: page('tree', 1, 'list contents of directories in a tree-like format', 'tree [-a] [directory ...]', `Tree is a recursive directory listing program that produces a depth
indented listing of files.

-a     All files are printed.  By default tree does not print hidden files
       (those beginning with a dot '.').`),
  clear: page('clear', 1, 'clear the terminal screen', 'clear [-x]', 'clear clears your terminal\'s screen if this is possible.'),
};
