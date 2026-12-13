# CourseKind public website

Run from the repository root with Python 3.10 or later.

```sh
python3 -m unittest discover -s site -p test_site.py
python3 site/build.py
python3 -m http.server 8080 --bind 127.0.0.1 --directory site/dist
```

Visit [the preview](http://127.0.0.1:8080). Try each prediction, adjust the arrival rate and open each course. The estimator assumes constant rates, an initially empty queue and no drops. Answers live only in the page. The lesson requires no sign-in, API or analytics.

Edit the two starter JSON files under `backend` for course changes. Rebuild to populate the HTML template. GitHub Actions publishes only the four generated files from a clean main checkout to [GitHub Pages](https://fakoli.github.io/coursekind/). The invitation-only app is deployed separately. To roll back the website, revert the site change through review and publish main again.
