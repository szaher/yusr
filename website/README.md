# Yusr Academy public website

An independent bilingual static site. Arabic is the default at / and English is at /en.html. Open public/index.html directly or run `python3 -m http.server 8080 --directory public` from this folder.

Edit copy and destinations in build.mjs, artwork in art.mjs, and styles and interactions directly in public/site.css and public/site.js. Run `node build.mjs` after template or artwork changes. The generated HTML and SVG files are included so hosting requires no runtime or package installation.

Serve **only public/** from the HTTPS virtual host for yusracademy.com with index.html as its index. Keep app.yusracademy.com on a separate virtual host pointing to the existing application. The website hands login and registration to that host in the selected language. Verify the app is secured and live before advertising enrollment. No student information is collected by this site.

The academy name, teaching model and free enrollment are based on the app's Arabic landing messages. The mark and illustrated cover are original concepts. Amiri Bold is distributed with its SIL Open Font License in public/Amiri-OFL.txt.
