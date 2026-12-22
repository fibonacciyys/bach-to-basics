# Built-in scores

Drop `.mxl`, `.musicxml` or `.xml` (uncompressed MusicXML) files here to make
them appear in the app's built-in library when running in local development
(the backend serves `./scores` relative to its own directory).

Docker deployments do NOT bake this folder into the image — docker-compose.yml
mounts a host directory read-only instead, so you can manage scores without
rebuilding:

```yaml
# docker-compose.yml (backend service)
environment:
  - BUILTIN_SCORES_DIR=/app/scores
volumes:
  - ${HOST_SCORES_DIR:-./backend/scores}:/app/scores:ro
```

Set `HOST_SCORES_DIR` in `.env` to point at your own scores folder, e.g.
`HOST_SCORES_DIR=/home/you/music/scores`.

This file only exists so the folder is present in git; it is excluded from the
Docker build context.
