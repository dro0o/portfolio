// CloudFront Function (viewer request) for pittman.dev. The bucket is private and read directly, so it
// doesn't serve index pages or know the app's routes; this does:
//   /                    -> /index.html          (any folder: its index.html)
//   /projects, /resume   -> /index.html          (no file extension: an app route)
//   /spatialanalysis     -> 301 /spatialanalysis/ (the hand-deployed demo is a folder of its own)
//   /media/x.png         -> unchanged            (a file)
// Missing files are a real 404 from the bucket, shown as the site's not-found page (public/404.html).
function handler(event) {
  var request = event.request
  var uri = request.uri
  if (uri.endsWith('/')) {
    request.uri = uri + 'index.html'
    return request
  }
  var last = uri.substring(uri.lastIndexOf('/') + 1)
  if (last.indexOf('.') !== -1) return request
  if (uri === '/spatialanalysis' || uri.startsWith('/spatialanalysis/')) {
    return { statusCode: 301, statusDescription: 'Moved Permanently', headers: { location: { value: uri + '/' } } }
  }
  request.uri = '/index.html'
  return request
}
