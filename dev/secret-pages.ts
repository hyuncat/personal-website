import type { AstroIntegration } from 'astro'
import { existsSync, readFileSync } from 'node:fs'
import { text } from 'node:stream/consumers'
import { parseEnv } from 'node:util'
import {
  readCookie,
  SECRET_COOKIE,
  verifyToken,
} from '../functions/_lib/secretToken'
import { onRequestPost as enter } from '../functions/api/secret'
import { onRequestGet as word } from '../functions/secret/s3/calendar/word'
import { onRequestPost as unlock } from '../functions/secret/s3/calendar/unlock'

// Astro dev does not run Pages Functions. Use the same handlers, signed
// cookies and ignored .dev.vars locally, without adding a static API route.
export const devSecretPages: AstroIntegration = {
  name: 'dev-secret-pages',
  hooks: {
    'astro:server:setup'({ server }) {
      const file = new URL('../.dev.vars', import.meta.url)
      if (!existsSync(file)) return
      const { SECRET_ROUTES, SECRET_SALT } = parseEnv(
        readFileSync(file, 'utf8'),
      )
      if (!SECRET_ROUTES || !SECRET_SALT) return
      const env = { SECRET_ROUTES, SECRET_SALT }

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || '/', 'http://localhost')
        const path = url.pathname.replace(/\/+$/, '')
        const entry = path === '/api/secret'
        if (
          !entry &&
          path !== '/secret/s3' &&
          !path.startsWith('/secret/s3/')
        ) {
          return next()
        }
        try {
          const post = req.method === 'POST'
          const request = new Request(url, {
            method: req.method,
            headers: { cookie: req.headers.cookie ?? '' },
            body: post ? await text(req) : undefined,
          })
          if (!entry) {
            const token = readCookie(request, SECRET_COOKIE)
            if (!token || !(await verifyToken(token, path, SECRET_SALT))) {
              res.statusCode = 404
              return res.end('Not found')
            }
          }
          const lookup =
            path === '/secret/s3/calendar/word' && req.method === 'GET'
          if (
            !lookup &&
            (!post || (!entry && path !== '/secret/s3/calendar/unlock'))
          ) {
            return next()
          }
          const response = lookup
            ? await word({ request })
            : await (entry ? enter : unlock)({ request, env })
          res.statusCode = response.status
          response.headers.forEach((value, key) => {
            // Local Astro runs on plain HTTP. Production cookies stay Secure.
            res.setHeader(
              key,
              key === 'set-cookie' ? value.replace('; Secure', '') : value,
            )
          })
          res.end(await response.text())
        } catch (error) {
          next(error)
        }
      })
    },
  },
}
