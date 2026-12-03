from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from tempfile import TemporaryDirectory
import os
from playwright.sync_api import sync_playwright

root=Path(__file__).parent
images=root/"images"; images.mkdir(exist_ok=True)
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
server=ThreadingHTTPServer(("127.0.0.1",0),partial(QuietHandler,directory=str(root)))
job=Thread(target=server.serve_forever,daemon=True)
job.start()
try:
    with TemporaryDirectory(dir=os.environ["TEMP"]) as tmp, sync_playwright() as p:
        exe=os.environ.get("HANDIN_BROWSER")
        browser=p.chromium.launch(executable_path=exe or None)
        context=browser.new_context(viewport={"width":1360,"height":1010},accept_downloads=True)
        page=context.new_page()
        external=[]
        page.on("request",lambda req:external.append(req.url) if req.url.startswith(("https://","http://")) and "127.0.0.1" not in req.url else None)
        page.goto(f"http://127.0.0.1:{server.server_port}")
        page.locator(".data-row").nth(4).wait_for()
        assert page.locator(".data-row").count()==5
        page.screenshot(path=str(images/"example.png"))
        with page.expect_download() as event:
            page.locator("#save").click()
        saved=Path(tmp)/"receipt.json"
        event.value.save_as(str(saved))
        page.locator("#reset").click()
        page.locator("#receipt").set_input_files(str(saved))
        page.locator("#old-status").get_by_text("4 reference files").wait_for()
        def fixture(name,data):
            return {"name":name,"mimeType":"text/plain","buffer":data.encode("utf-8")}
        page.locator("#new-files").set_input_files([fixture("report.txt","Room 219\nMonday 09:00\n"),fixture("review-notes.txt","Bring ruler and paper."),fixture("slides.txt","Studio notes, week 4.")])
        page.locator(".data-row").nth(3).wait_for()
        assert sorted(page.locator(".status").all_text_contents())==sorted(["Contents differ","Missing","Name differs","Unchanged"])
        page.screenshot(path=str(images/"receipt-comparison.png"))
        page.locator("#receipt").set_input_files(fixture("invalid.json","not json"))
        page.locator("#notice").get_by_text("The selected file is not valid JSON.").wait_for()
        page.locator("#example").click()
        page.locator(".data-row").nth(4).wait_for()
        page.set_viewport_size({"width":390,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not external, external
        print("Passed the live example, export, reload, comparison, malformed receipt, mobile-width and local-network checks.")
        browser.close()
finally:
    server.shutdown()
    server.server_close()
    job.join()
