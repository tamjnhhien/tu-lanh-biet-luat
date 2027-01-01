# CI chỉ gọi bốn lệnh này. Bên trong dùng ngôn ngữ gì là tùy trang.
.PHONY: setup check build clean build-core build-web

ESBUILD = ./node_modules/.bin/esbuild
TAU_BANNER = var tau_file_system,tau_user_input,tau_user_output,tau_user_error,nodejs_file_system,nodejs_user_input,nodejs_user_output,nodejs_user_error,indicator;

setup:   ## cài thư viện
	npm ci

build-core:
	mkdir -p dist
	$(ESBUILD) core/core.js --bundle --minify --format=esm --outfile=dist/core.js --loader:.pl=text \
	  --alias:readline-sync=./core/rong.js --alias:fs=./core/rong.js --alias:path=./core/rong.js \
	  "--banner:js=$(TAU_BANNER)"

build-web:
	mkdir -p dist
	cp web/index.html web/styles.css dist/
	$(ESBUILD) web/src/app.js --bundle --minify --format=esm --outfile=dist/app.js --loader:.pl=text \
	  --external:./core.js

check: build-core  ## lint và test
	node --test "core/**/*.test.mjs"

# Gọi make con: nếu không, `make check build` sẽ xóa dist/core.js rồi tưởng nó đã dựng xong.
build: clean  ## xuất trang tĩnh vào dist/
	$(MAKE) build-core build-web

clean:
	rm -rf dist
