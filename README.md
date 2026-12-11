<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/psy-suite/psyrev-dark.svg">
    <img src=".github/psy-suite/psyrev-light.svg" alt="PsyRev" width="360">
  </picture>
</h1>
<p align="center"><em>Unleash Your Music</em></p>

PsyRev is a self-hosted review tool for video and audio. Upload a cut, share the folder with the people who need to see it, and collect their comments at the exact timecode.

It works in the browser on desktop and phone, in English and German.

## What it does

- **Timecode comments** with replies and drawings on the frame
- **Folders** you share with individual accounts; they see them under *Shared with me*
- **Users** managed in the app: names, upload rights, administrators, passwords
- **Light and dark** theme

## Running it

PsyRev runs with Docker Compose. The recipe and its instructions are in [`deploy/compose/psyrev`](deploy/compose/psyrev/).

## License

PsyRev is free software under the GPL-2.0, see [LICENSE](LICENSE). It is based on [Clapshot](https://github.com/elonen/clapshot) by Jarno Elonen. The sign-in service in [`auth/`](auth/) is based on [HTWicket](https://github.com/elonen/htwicket) (MIT or Apache-2.0). The original Clapshot documentation is in [`doc/`](doc/), starting with [`doc/upstream-README.md`](doc/upstream-README.md).
