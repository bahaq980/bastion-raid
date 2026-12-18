.PHONY: check sim validate bot list tune

check:
	npm run check

validate:
	npm run validate:data

sim:
	npm run sim:balance -- --bot=fortress --runs=50

bot:
	npm run gen:bot -- --name="Сгенерированный бот" --difficulty=medium

list:
	npm run list:data

tune:
	npm run tune -- $(ARGS)
