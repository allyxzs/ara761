.PHONY: build test demo grafico serve assets check clean

build:
	./bin/ara761 --version

test:
	node --test tests/*.test.ts

demo:
	./bin/ara761 demo

grafico:
	./bin/ara761 grafico > assets/grafico.svg

serve:
	./bin/ara761 serve

assets:
	python3 tools/make_assets.py

check: test
	./bin/ara761 grafico > /tmp/ara761-grafico-check.svg
	diff assets/grafico.svg /tmp/ara761-grafico-check.svg
	./bin/ara761 demo > /dev/null
	./bin/ara761 analisar exemplo/trace.json > /dev/null

clean:
	rm -rf node_modules dist
