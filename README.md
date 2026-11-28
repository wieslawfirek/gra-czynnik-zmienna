# Misja badacza: od czynnika do zmiennej

Gra edukacyjna „Algorytm na zdrowie” z panelem sesji klasowych.

## Korzystanie

1. Nauczyciel otwiera stronę i wpisuje nazwę klasy.
2. Zachowuje prywatny link panelu (bez konta i hasła). Link jest też zapamiętywany lokalnie w tej przeglądarce.
3. Uczniom udostępnia **wyłącznie kod QR lub link dla uczniów**. Uczniowie wpisują imię lub uzgodniony pseudonim.
4. Panel odświeża postęp co 5 sekund. Wyniki są obliczane na serwerze z odpowiedzi, niezależnie od punktów przesłanych przez przeglądarkę.
5. Po etapie 3 uczeń wybiera „Zakończ i wyślij wynik”. Etap 3 zawiera samoocenę i przykład do oceny nauczyciela, bez dodatkowych punktów.
6. CSV zawiera wszystkie próby oraz odpowiedzi na każde zadanie i otwiera się w Excelu. „Raport PDF / drukuj” otwiera okno drukowania; należy wybrać „Zapisz jako PDF”. Raport zawiera tabelę ostatnich wyników i trudności klasy.
7. Nauczyciel może zamknąć lub ponownie otworzyć sesję oraz trwale usunąć ją wraz z wynikami.

Ponowna gra tworzy kolejną próbę tego samego ucznia. Średnia klasy uwzględnia wyłącznie ostatnie, zakończone próby. W trybie samodzielnym wyniki nie są wysyłane.

## Oryginalna gra

`game.html` zawiera dotychczasową grę: te same pytania, kolejność etapów, losowanie kart, punktację i informacje zwrotne. Dodano wyłącznie komunikaty `postMessage` do otaczającego panelu. Samodzielna gra pozostaje dostępna pod `game.html`.

## Architektura

- GitHub Pages: `index.html`, `sessions.js`, `sessions.css`, `game.html`.
- Lokalnie dołączony generator QR `vendor/qrcode.js`: qrcode-generator 1.4.4, Kazuhiko Arase, MIT (nagłówek licencyjny w pliku). Żadne linki sesji nie są wysyłane zewnętrznemu generatorowi QR.
- Supabase Edge Function `czynnik-sessions`: publiczny endpoint z osobną autoryzacją tokenem nauczyciela lub ucznia dla chronionych operacji. `verify_jwt=false`, bo aplikacja nie korzysta z kont Supabase Auth.
- Tabele `czynnik_sessions`, `czynnik_players`, `czynnik_attempts` mają RLS i odebrane uprawnienia `anon`/`authenticated`. Dostęp tylko przez backend `service_role`. Tokeny są przechowywane jako SHA-256; klucz serwisowy nigdy nie trafia do frontendu.
- Własne przykłady są wyświetlane jako tekst; CSV neutralizuje formuły arkuszy.
- Błędy zapisu są pokazywane uczniowi, z ponowieniem i odzyskiwaniem oczekującego zapisu w tej samej karcie. Nie należy zamykać strony przed potwierdzeniem zapisu.

## Wdrożenie i test

Frontend nie wymaga procesu budowania. Publikacja GitHub Pages z gałęzi `main`, katalog główny. Backend jest wdrażany osobno z `supabase/functions/czynnik-sessions/`; definicja tabel w `supabase/schema.sql` służy do odtworzenia nowej instalacji, nie do ponownego uruchamiania na istniejącej bazie. Przy przenosinach należy zaktualizować adres `API` w `sessions.js`.

Uruchom `python -m http.server 8765`, a następnie `python tests/smoke.py` (Python Playwright z Chromium). Test tworzy własną sesję, przechodzi całą grę w osobnym kontekście ucznia, sprawdza eksport, kontrolę dostępu, ponowną próbę i zamknięcie sesji, po czym usuwa dane testowe.

Test integracyjny DOM z działającym backendem (bez przeglądarki): zainstaluj `jsdom@26.1.0` w katalogu tymczasowym, np. `npm install --prefix /tmp/czynnik-test jsdom@26.1.0`, następnie uruchom `NODE_PATH=/tmp/czynnik-test/node_modules node tests/integration.cjs`. Wymaga `curl`. Test sam uruchamia lokalny serwer i usuwa utworzoną sesję. Obejmuje pełną rozgrywkę, zapis etapu 3, eksport CSV, wywołanie drukowania oraz odmowę dostępu bez poprawnego tokenu. Kontrola wizualna i rzeczywiste drukowanie PDF wymagają przeglądarki.
