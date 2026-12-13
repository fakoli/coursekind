const form = document.querySelector('#predict')
const answer = document.querySelector('#answer')
const lab = document.querySelector('#lab')
const rate = document.querySelector('#rate')
const choices = [...form.querySelectorAll('button')]

function simulate() {
  const waiting = Math.max(0, Number(rate.value) - 30) * 15
  document.querySelector('#value').textContent = rate.value + ' requests/s'
  document.querySelector('#backlog').textContent = waiting + ' waiting after 15 seconds. ' +
    (waiting ? 'The queue grows by ' + (rate.value - 30) + ' per second.' : 'There is enough capacity for every arrival.')
}

form.addEventListener('submit', event => {
  event.preventDefault()
  const selected = event.submitter
  if (!selected) return
  choices.forEach(button => button.setAttribute('aria-pressed', String(button === selected)))
  const reason = {
    12: 'That’s the increase per second.',
    180: 'Exactly.',
    450: 'That’s how many requests finished.'
  }
  answer.textContent = reason[selected.textContent] + ' Each second, 42 arrive and 30 finish. Over 15 seconds, 12 × 15 leaves 180 waiting.'
  lab.hidden = false
  rate.value = '42'
  simulate()
})
rate.addEventListener('input', simulate)
document.querySelector('#reset').addEventListener('click', () => {
  lab.hidden = true
  answer.textContent = ''
  lab.querySelectorAll('details').forEach(detail => detail.open = false)
  choices.forEach(button => button.removeAttribute('aria-pressed'))
  choices[0].focus()
})
